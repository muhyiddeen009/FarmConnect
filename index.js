require('dotenv').config();
const express = require('express');
const path = require('path');
const bcrypt = require('bcrypt');
const session = require('express-session');
const multer = require('multer');
const { rateLimit } = require('express-rate-limit');
const supabase = require('./config');
const { askAgronomist } = require('./ai/route');

const app = express();

app.set('trust proxy', 1);

app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, '../public')));

app.use(session({
    secret: process.env.SESSION_SECRET || 'farmconnect-pan-african-secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        maxAge: 1000 * 60 * 60 * 24
    }
}));

// Rate Limiters
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 15,
    message: 'Too many login or signup attempts. Please try again after 15 minutes.'
});

const aiLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 20,
    message: 'Hourly AI advisor limit reached. Please try again later.'
});

// Login Protection Middleware
function requireAuth(req, res, next) {
    if (!req.session || !req.session.username) {
        return res.redirect('/');
    }
    next();
}

// Memory Storage for Supabase Storage Uploads
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (file.mimetype.startsWith('image/')) {
            cb(null, true);
        } else {
            cb(new Error('Only image files are allowed.'));
        }
    }
});

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '../views'));

// 1. Public Auth & Info Pages
app.get('/', (req, res) => {
    res.render('login');
});

app.get('/signup', (req, res) => {
    res.render('signup');
});

app.get('/about', (req, res) => {
    res.render('about');
});

app.get('/logout', (req, res) => {
    req.session.destroy(() => {
        res.redirect('/');
    });
});

// 2. Register User with Role
app.post('/signup', authLimiter, async (req, res) => {
    try {
        const username = req.body.username.trim();
        const plainPassword = req.body.password;
        const role = req.body.role === 'buyer' ? 'buyer' : 'farmer';

        const { data: existingUser } = await supabase
            .from('users')
            .select('username')
            .eq('username', username)
            .single();

        if (existingUser) {
            return res.send('User already exists. Please choose a different username.');
        }

        const hashedPassword = await bcrypt.hash(plainPassword, 10);
        const { error } = await supabase
            .from('users')
            .insert([{ username, password: hashedPassword, role }]);

        if (error) throw error;
        res.redirect('/');
    } catch (err) {
        console.error(err);
        res.send('Error registering user.');
    }
});

// 3. Login User -> Route by Role
app.post('/login', authLimiter, async (req, res) => {
    try {
        const { data: user, error } = await supabase
            .from('users')
            .select('*')
            .eq('username', req.body.username.trim())
            .single();

        if (error || !user) {
            return res.send('Username cannot be found.');
        }

        const isPasswordMatch = await bcrypt.compare(req.body.password, user.password);
        if (!isPasswordMatch) {
            return res.send('Wrong password.');
        }

        req.session.username = user.username;
        req.session.role = user.role || 'farmer';

        if (req.session.role === 'farmer') {
            res.redirect('/farmer-dashboard');
        } else {
            res.redirect('/home');
        }
    } catch (err) {
        console.error(err);
        res.send('Wrong login details.');
    }
});

// 4. Dedicated Farmer Dashboard
app.get('/farmer-dashboard', requireAuth, async (req, res) => {
    const { data: myListings } = await supabase
        .from('produce')
        .select('*')
        .eq('owner_username', req.session.username)
        .order('created_at', { ascending: false });

    res.render('farmer-dashboard', {
        username: req.session.username,
        myListings: myListings || [],
        aiAnswer: null
    });
});

// 5. Public Pan-African Marketplace
app.get('/home', requireAuth, async (req, res) => {
    try {
        const selectedCountry = req.query.country || '';
        const searchCrop = req.query.crop || '';

        let query = supabase
            .from('produce')
            .select('*')
            .order('created_at', { ascending: false });

        if (selectedCountry) {
            query = query.ilike('country', `%${selectedCountry}%`);
        }
        if (searchCrop) {
            query = query.ilike('item_name', `%${searchCrop}%`);
        }

        const { data: listings } = await query;

        res.render('home', {
            listings: listings || [],
            selectedCountry,
            searchCrop,
            aiAnswer: null
        });
    } catch (err) {
        console.error(err);
        res.render('home', {
            listings: [],
            selectedCountry: '',
            searchCrop: '',
            aiAnswer: null
        });
    }
});

// 6. Post New Produce with Supabase Storage Upload
app.post('/add-produce', requireAuth, upload.single('produce_image'), async (req, res) => {
    try {
        const owner_username = req.session.username;
        let image_url = null;

        if (req.file) {
            const fileName = `${Date.now()}-${req.file.originalname.replace(/\s+/g, '_')}`;
            const { error: uploadError } = await supabase.storage
                .from('harvest-photos')
                .upload(fileName, req.file.buffer, {
                    contentType: req.file.mimetype
                });

            if (uploadError) throw uploadError;

            const { data: publicUrlData } = supabase.storage
                .from('harvest-photos')
                .getPublicUrl(fileName);

            image_url = publicUrlData.publicUrl;
        }

        const {
            farmer_name,
            item_name,
            category,
            quantity,
            price,
            currency,
            country,
            city_region,
            whatsapp_phone
        } = req.body;

        const { error } = await supabase
            .from('produce')
            .insert([{
                owner_username,
                farmer_name,
                item_name,
                category,
                quantity,
                price,
                currency,
                country,
                city_region,
                whatsapp_phone,
                image_url
            }]);

        if (error) throw error;
        res.redirect(req.session.role === 'farmer' ? '/farmer-dashboard' : '/home');
    } catch (err) {
        console.error(err);
        res.send('Error posting produce listing.');
    }
});

// 7. Edit Price & Quantity
app.post('/edit-produce/:id', requireAuth, async (req, res) => {
    try {
        const { price, quantity } = req.body;
        await supabase
            .from('produce')
            .update({ price, quantity })
            .eq('id', req.params.id)
            .eq('owner_username', req.session.username);

        res.redirect('/farmer-dashboard');
    } catch (err) {
        console.error(err);
        res.send('Error updating listing.');
    }
});

// 8. Delete Farmer's Own Listing
app.post('/delete-produce/:id', requireAuth, async (req, res) => {
    try {
        await supabase
            .from('produce')
            .delete()
            .eq('id', req.params.id)
            .eq('owner_username', req.session.username);

        res.redirect('/farmer-dashboard');
    } catch (err) {
        console.error(err);
        res.send('Error deleting listing.');
    }
});

// 9. Farmer Dashboard AI Route
app.post('/farmer-ask-ai', requireAuth, aiLimiter, async (req, res) => {
    try {
        const { data: myListings } = await supabase
            .from('produce')
            .select('*')
            .eq('owner_username', req.session.username)
            .order('created_at', { ascending: false });

        const aiAnswer = await askAgronomist({
            messages: [{ role: 'user', content: req.body.question }],
            farmContext: JSON.stringify({
                farmer: req.session.username,
                country: req.body.country || 'Africa',
                farmerInventory: myListings || []
            })
        });

        res.render('farmer-dashboard', {
            username: req.session.username,
            myListings: myListings || [],
            aiAnswer
        });
    } catch (err) {
        console.error(err);
        res.send(`AI Advisor error: ${err.message}`);
    }
});

// 10. Public Marketplace AI Route
app.post('/ask-ai', requireAuth, aiLimiter, async (req, res) => {
    try {
        const { data: listings } = await supabase
            .from('produce')
            .select('*')
            .order('created_at', { ascending: false });

        const aiAnswer = await askAgronomist({
            messages: [{ role: 'user', content: req.body.question }],
            farmContext: JSON.stringify({
                country: req.body.country || 'Africa',
                availableProduce: listings || []
            })
        });

        res.render('home', {
            listings: listings || [],
            selectedCountry: '',
            searchCrop: '',
            aiAnswer
        });
    } catch (err) {
        console.error(err);
        res.send(`AI Advisor error: ${err.message}`);
    }
});

// 11. Pan-African Community Interaction Hub
app.get('/community', requireAuth, async (req, res) => {
    try {
        const selectedTopic = req.query.topic || '';
        let query = supabase
            .from('community_posts')
