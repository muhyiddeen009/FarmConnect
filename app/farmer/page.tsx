"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";

type Crop = {
  id: string;
  name: string;
  field: string;
  area: string;
  stage: string;
  plantedOn: string;
  harvestDate: string;
};

type InventoryItem = {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  reorderAt: number;
  price: number;
};

type FarmOrder = {
  id: string;
  buyer: string;
  produce: string;
  quantity: number;
  unit: string;
  total: number;
  status: "New" | "Preparing" | "Ready for pickup" | "Complete";
};

type WorkspaceData = {
  crops: Crop[];
  inventory: InventoryItem[];
  orders: FarmOrder[];
};

type Tab = "Overview" | "Crops" | "Inventory" | "Orders" | "Finances" | "AI assistant";
type ChatMessage = { role: "user" | "assistant"; content: string };

const storageKey = "farmconnect-farmer-workspace-v1";
const tabs: Tab[] = ["Overview", "Crops", "Inventory", "Orders", "Finances", "AI assistant"];

const startingData: WorkspaceData = {
  crops: [
    { id: "crop-1", name: "Heirloom tomatoes", field: "North field", area: "2 acres", stage: "Flowering", plantedOn: "2026-10-12", harvestDate: "2027-01-05" },
    { id: "crop-2", name: "Kale", field: "River plot", area: "1 acre", stage: "Growing", plantedOn: "2026-11-02", harvestDate: "2027-01-18" },
    { id: "crop-3", name: "Sweet corn", field: "East field", area: "3 acres", stage: "Seedling", plantedOn: "2026-12-01", harvestDate: "2027-03-10" },
  ],
  inventory: [
    { id: "stock-1", name: "Heirloom tomatoes", quantity: 42, unit: "kg", reorderAt: 20, price: 80 },
    { id: "stock-2", name: "Kale", quantity: 12, unit: "bunches", reorderAt: 15, price: 45 },
    { id: "stock-3", name: "Sweet corn", quantity: 85, unit: "kg", reorderAt: 25, price: 65 },
  ],
  orders: [
    { id: "FC-1042", buyer: "Green Basket Market", produce: "Heirloom tomatoes", quantity: 20, unit: "kg", total: 1600, status: "New" },
    { id: "FC-1041", buyer: "Amina's Kitchen", produce: "Kale", quantity: 8, unit: "bunches", total: 360, status: "Preparing" },
    { id: "FC-1040", buyer: "Fresh Corner Grocers", produce: "Sweet corn", quantity: 30, unit: "kg", total: 1950, status: "Ready for pickup" },
  ],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isWorkspaceData(value: unknown): value is WorkspaceData {
  return (
    isRecord(value) &&
    Array.isArray(value.crops) &&
    value.crops.every(
      (crop) =>
        isRecord(crop) &&
        ["id", "name", "field", "area", "stage", "plantedOn", "harvestDate"].every(
          (key) => typeof crop[key] === "string",
        ),
    ) &&
    Array.isArray(value.inventory) &&
    value.inventory.every(
      (item) =>
        isRecord(item) &&
        ["id", "name", "unit"].every((key) => typeof item[key] === "string") &&
        ["quantity", "reorderAt", "price"].every((key) => typeof item[key] === "number"),
    ) &&
    Array.isArray(value.orders) &&
    value.orders.every(
      (order) =>
        isRecord(order) &&
        ["id", "buyer", "produce", "unit", "status"].every((key) => typeof order[key] === "string") &&
        ["quantity", "total"].every((key) => typeof order[key] === "number"),
    )
  );
}

function isOrderStatus(value: string): value is FarmOrder["status"] {
  return ["New", "Preparing", "Ready for pickup", "Complete"].includes(value);
}

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: "KES",
    maximumFractionDigits: 0,
  }).format(amount);
}

function displayDate(date: string) {
  return new Intl.DateTimeFormat("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${date}T00:00:00`));
}

export default function FarmerWorkspace() {
  const [activeTab, setActiveTab] = useState<Tab>("Overview");
  const [data, setData] = useState<WorkspaceData>(startingData);
  const [ready, setReady] = useState(false);
  const [storageNotice, setStorageNotice] = useState("");
  const [showCropForm, setShowCropForm] = useState(false);
  const [showStockForm, setShowStockForm] = useState(false);
  const [cropForm, setCropForm] = useState({ name: "", field: "", area: "", harvestDate: "" });
  const [stockForm, setStockForm] = useState({ name: "", quantity: "", unit: "", price: "" });
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [assistantLoading, setAssistantLoading] = useState(false);
  const [assistantError, setAssistantError] = useState("");
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (isWorkspaceData(parsed)) {
          setData(parsed);
        } else {
          setStorageNotice("Saved workspace data could not be read. Showing the demo workspace instead.");
        }
      }
    } catch {
      setStorageNotice("Browser storage is unavailable. Changes will only last for this visit.");
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(data));
    } catch {
      setStorageNotice("Changes could not be saved in this browser.");
    }
  }, [data, ready]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [chatMessages, assistantLoading]);

  const revenue = useMemo(
    () => data.orders.filter((order) => order.status !== "Complete").reduce((total, order) => total + order.total, 0),
    [data.orders],
  );
  const lowStock = data.inventory.filter((item) => item.quantity <= item.reorderAt).length;
  const upcomingHarvests = data.crops.filter((crop) => {
    const daysUntilHarvest = (new Date(`${crop.harvestDate}T00:00:00`).getTime() - Date.now()) / 86_400_000;
    return daysUntilHarvest >= 0 && daysUntilHarvest <= 21;
  });

  function addCrop(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = cropForm.name.trim();
    if (!name || !cropForm.field.trim() || !cropForm.harvestDate) return;
    setData((current) => ({
      ...current,
      crops: [
        ...current.crops,
        {
          id: `crop-${Date.now()}`,
          name,
          field: cropForm.field.trim(),
          area: cropForm.area.trim() || "Not set",
          stage: "Planned",
          plantedOn: new Date().toISOString().slice(0, 10),
          harvestDate: cropForm.harvestDate,
        },
      ],
    }));
    setCropForm({ name: "", field: "", area: "", harvestDate: "" });
    setShowCropForm(false);
  }

  function addInventoryItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const quantity = Number(stockForm.quantity);
    const price = Number(stockForm.price);
    if (!stockForm.name.trim() || !stockForm.unit.trim() || !Number.isFinite(quantity) || quantity < 0 || !Number.isFinite(price) || price < 0) return;
    setData((current) => ({
      ...current,
      inventory: [
        ...current.inventory,
        {
          id: `stock-${Date.now()}`,
          name: stockForm.name.trim(),
          quantity,
          unit: stockForm.unit.trim(),
          reorderAt: 10,
          price,
        },
      ],
    }));
    setStockForm({ name: "", quantity: "", unit: "", price: "" });
    setShowStockForm(false);
  }

  function updateOrderStatus(id: string, status: FarmOrder["status"]) {
    setData((current) => ({
      ...current,
      orders: current.orders.map((order) => (order.id === id ? { ...order, status } : order)),
    }));
  }

  async function askAssistant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = chatInput.trim();
    if (!question || assistantLoading) return;

    const nextMessages: ChatMessage[] = [...chatMessages, { role: "user", content: question }];
    setChatMessages(nextMessages);
    setChatInput("");
    setAssistantError("");
    setAssistantLoading(true);

    try {
      const response = await fetch("/api/farm-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextMessages.slice(-8),
          farmContext: JSON.stringify({
            crops: data.crops.map(({ name, field, area, stage, harvestDate }) => ({ name, field, area, stage, harvestDate })),
            inventory: data.inventory.map(({ name, quantity, unit, reorderAt, price }) => ({ name, quantity, unit, reorderAt, price })),
            orders: data.orders.map(({ produce, quantity, unit, status, total }) => ({ produce, quantity, unit, status, total })),
          }),
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok || !isRecord(result)) {
        const message = isRecord(result) && typeof result.error === "string" ? result.error : "The assistant could not answer right now.";
        throw new Error(message);
      }
      if (typeof result.answer !== "string") {
        throw new Error("The assistant returned an invalid response.");
      }
      const answer = result.answer;
      setChatMessages((current) => [...current, { role: "assistant", content: answer }]);
    } catch (error) {
      setAssistantError(error instanceof Error ? error.message : "The assistant could not answer right now.");
    } finally {
      setAssistantLoading(false);
    }
  }

  return (
    <main className="farmer-app">
      <aside className="farmer-sidebar">
        <a className="brand farmer-brand" href="/" aria-label="FarmConnect home">
          <span className="brand-mark" aria-hidden="true">f</span>
          <span>farm<span className="brand-light">connect</span></span>
        </a>
        <div className="workspace-label">FARMER WORKSPACE</div>
        <nav className="farmer-nav" aria-label="Farmer workspace">
          {tabs.map((tab) => (
            <button
              key={tab}
              className={activeTab === tab ? "farmer-nav-link selected" : "farmer-nav-link"}
              onClick={() => setActiveTab(tab)}
              aria-current={activeTab === tab ? "page" : undefined}
            >
              <span className="farmer-nav-icon" aria-hidden="true">{tab === "Overview" ? "⌂" : tab === "Crops" ? "✳" : tab === "Inventory" ? "▤" : tab === "Orders" ? "⇄" : tab === "Finances" ? "◷" : "✧"}</span>
              {tab}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <span className="farm-avatar" aria-hidden="true">AK</span>
          <span><strong>Amara Kamau</strong><small>Green Valley Farm</small></span>
        </div>
      </aside>

      <section className="farmer-main">
        <header className="farmer-topbar">
          <div className="mobile-farmer-brand">
            <a className="brand" href="/"><span className="brand-mark" aria-hidden="true">f</span><span>farm<span className="brand-light">connect</span></span></a>
          </div>
          <div className="farmer-breadcrumb"><a href="/">Marketplace</a><span>/</span><strong>Farmer workspace</strong></div>
          <a className="farmer-market-link" href="/">View marketplace <span aria-hidden="true">↗</span></a>
        </header>

        <div className="farmer-content">
          <div className="farmer-page-heading">
            <div>
              <div className="eyebrow"><span className="eyebrow-dot" /> YOUR FARM, AT A GLANCE</div>
              <h1>{activeTab === "Overview" ? "Welcome back, Amara." : activeTab}</h1>
              <p>Keep your crops, stock, and customer orders moving forward.</p>
            </div>
            <span className="demo-pill"><span /> Demo workspace · saved in this browser</span>
          </div>
          {storageNotice && <p className="storage-notice" role="status">{storageNotice}</p>}

          {activeTab === "Overview" && (
            <>
              <div className="farmer-metrics">
                <article className="metric-card"><span>Active crop records</span><strong>{data.crops.length}</strong><small><span className="metric-icon">✳</span> Across your growing fields</small></article>
                <article className="metric-card"><span>Upcoming harvests</span><strong>{upcomingHarvests.length}</strong><small><span className="metric-icon">↗</span> Within the next 3 weeks</small></article>
                <article className="metric-card"><span>Open orders</span><strong>{data.orders.filter((order) => order.status !== "Complete").length}</strong><small><span className="metric-icon">⇄</span> {formatCurrency(revenue)} in order value</small></article>
                <article className={lowStock ? "metric-card metric-warning" : "metric-card"}><span>Low-stock items</span><strong>{lowStock}</strong><small><span className="metric-icon">▤</span> Check your inventory</small></article>
              </div>

              <div className="farmer-overview-grid">
                <section className="farmer-panel harvest-panel">
                  <div className="farmer-panel-heading"><div><h2>Coming up to harvest</h2><p>Plan ahead for produce that will be ready soon.</p></div><button className="subtle-link" onClick={() => setActiveTab("Crops")}>View crops <span>→</span></button></div>
                  {upcomingHarvests.length ? (
                    <div className="harvest-list">
                      {upcomingHarvests.map((crop) => <div className="harvest-row" key={crop.id}><span className="crop-symbol">✳</span><div><strong>{crop.name}</strong><small>{crop.field} · {crop.area}</small></div><time dateTime={crop.harvestDate}>{displayDate(crop.harvestDate)}</time></div>)}
                    </div>
                  ) : <p className="empty-copy">No harvests expected in the next 3 weeks.</p>}
                </section>
                <section className="farmer-panel task-panel">
                  <div className="farmer-panel-heading"><div><h2>Today on the farm</h2><p>A few things to keep your week on track.</p></div></div>
                  <ul className="farm-task-list">
                    <li><span className="task-check">✓</span><span><strong>Review new customer orders</strong><small>Keep buyers up to date on availability.</small></span></li>
                    <li><span className="task-dot" /><span><strong>Check kale stock levels</strong><small>{lowStock ? "One or more items are below your reorder point." : "Inventory is looking good."}</small></span></li>
                    <li><span className="task-dot" /><span><strong>Prepare for upcoming harvest</strong><small>{upcomingHarvests.length} crop{upcomingHarvests.length === 1 ? "" : "s"} coming up soon.</small></span></li>
                  </ul>
                </section>
              </div>

              <section className="farmer-panel recent-orders">
                <div className="farmer-panel-heading"><div><h2>Recent orders</h2><p>Track what your buyers are waiting for.</p></div><button className="subtle-link" onClick={() => setActiveTab("Orders")}>All orders <span>→</span></button></div>
                <OrderTable orders={data.orders.slice(0, 3)} onStatusChange={updateOrderStatus} compact />
              </section>
            </>
          )}

          {activeTab === "Crops" && (
            <section className="farmer-panel full-panel">
              <div className="farmer-panel-heading"><div><h2>Crop planning</h2><p>Track what is growing, where it is planted, and when it is expected.</p></div><button className="farmer-action" onClick={() => setShowCropForm((open) => !open)}>{showCropForm ? "Cancel" : "+ Add crop"}</button></div>
              {showCropForm && <form className="farmer-form" onSubmit={addCrop}><label>Crop name<input required value={cropForm.name} onChange={(event) => setCropForm({ ...cropForm, name: event.target.value })} placeholder="e.g. Red onions" /></label><label>Field or plot<input required value={cropForm.field} onChange={(event) => setCropForm({ ...cropForm, field: event.target.value })} placeholder="e.g. South field" /></label><label>Area<input value={cropForm.area} onChange={(event) => setCropForm({ ...cropForm, area: event.target.value })} placeholder="e.g. 1 acre" /></label><label>Expected harvest<input required type="date" value={cropForm.harvestDate} onChange={(event) => setCropForm({ ...cropForm, harvestDate: event.target.value })} /></label><button className="farmer-action" type="submit">Save crop</button></form>}
              <div className="table-scroll"><table className="farmer-table"><thead><tr><th>Crop</th><th>Field</th><th>Area</th><th>Growth stage</th><th>Planted</th><th>Expected harvest</th></tr></thead><tbody>{data.crops.map((crop) => <tr key={crop.id}><td><strong>{crop.name}</strong></td><td>{crop.field}</td><td>{crop.area}</td><td><span className="status-chip status-growing">{crop.stage}</span></td><td>{displayDate(crop.plantedOn)}</td><td>{displayDate(crop.harvestDate)}</td></tr>)}</tbody></table></div>
              {!data.crops.length && <p className="empty-copy">No crop records yet. Add your first crop to start planning.</p>}
            </section>
          )}

          {activeTab === "Inventory" && (
            <section className="farmer-panel full-panel">
              <div className="farmer-panel-heading"><div><h2>Produce inventory</h2><p>Keep track of available stock and your reorder points.</p></div><button className="farmer-action" onClick={() => setShowStockForm((open) => !open)}>{showStockForm ? "Cancel" : "+ Add produce"}</button></div>
              {showStockForm && <form className="farmer-form" onSubmit={addInventoryItem}><label>Produce<input required value={stockForm.name} onChange={(event) => setStockForm({ ...stockForm, name: event.target.value })} placeholder="e.g. Red onions" /></label><label>Available quantity<input required min="0" step="any" type="number" value={stockForm.quantity} onChange={(event) => setStockForm({ ...stockForm, quantity: event.target.value })} /></label><label>Unit<input required value={stockForm.unit} onChange={(event) => setStockForm({ ...stockForm, unit: event.target.value })} placeholder="kg, bunches..." /></label><label>Price per unit (KES)<input required min="0" step="any" type="number" value={stockForm.price} onChange={(event) => setStockForm({ ...stockForm, price: event.target.value })} /></label><button className="farmer-action" type="submit">Save produce</button></form>}
              {lowStock > 0 && <p className="inventory-alert"><span aria-hidden="true">!</span> {lowStock} item{lowStock === 1 ? "" : "s"} at or below the reorder point. Review stock before confirming new orders.</p>}
              <div className="table-scroll"><table className="farmer-table"><thead><tr><th>Produce</th><th>Available</th><th>Reorder point</th><th>Price / unit</th><th>Stock status</th></tr></thead><tbody>{data.inventory.map((item) => { const isLow = item.quantity <= item.reorderAt; return <tr key={item.id}><td><strong>{item.name}</strong></td><td>{item.quantity} {item.unit}</td><td>{item.reorderAt} {item.unit}</td><td>{formatCurrency(item.price)}</td><td><span className={isLow ? "status-chip status-low" : "status-chip status-in-stock"}>{isLow ? "Low stock" : "In stock"}</span></td></tr>; })}</tbody></table></div>
              {!data.inventory.length && <p className="empty-copy">No inventory records yet. Add produce to track your stock.</p>}
            </section>
          )}

          {activeTab === "Orders" && (
            <section className="farmer-panel full-panel">
              <div className="farmer-panel-heading"><div><h2>Buyer orders</h2><p>Update order progress so buyers know what to expect.</p></div></div>
              <OrderTable orders={data.orders} onStatusChange={updateOrderStatus} />
              {!data.orders.length && <p className="empty-copy">No orders yet. Buyer enquiries from the marketplace can become your first orders.</p>}
            </section>
          )}

          {activeTab === "Finances" && (
            <>
              <div className="finance-summary">
                <article className="metric-card"><span>Open order value</span><strong>{formatCurrency(revenue)}</strong><small>From orders not yet completed</small></article>
                <article className="metric-card"><span>Completed orders</span><strong>{data.orders.filter((order) => order.status === "Complete").length}</strong><small>Marked complete in this workspace</small></article>
                <article className="metric-card"><span>Listed stock value</span><strong>{formatCurrency(data.inventory.reduce((sum, item) => sum + item.quantity * item.price, 0))}</strong><small>Estimated from current inventory</small></article>
              </div>
              <section className="farmer-panel full-panel finance-note"><div className="farmer-panel-heading"><div><h2>Simple sales snapshot</h2><p>Use this overview to keep an eye on potential sales from active orders and available produce.</p></div></div><div className="finance-disclaimer"><span aria-hidden="true">i</span><p>This is an operational estimate, not accounting software. It does not include fees, expenses, taxes, or payment reconciliation.</p></div><button className="subtle-link" onClick={() => setActiveTab("Orders")}>Review orders <span>→</span></button></section>
            </>
          )}

          {activeTab === "AI assistant" && (
            <section className="farmer-panel assistant-panel">
              <div className="farmer-panel-heading"><div><h2>Your AI farm assistant</h2><p>Ask about crop planning, harvest timing, or the inventory in this workspace.</p></div><span className="assistant-powered">OPENAI</span></div>
              <div className="assistant-caution"><span aria-hidden="true">i</span><p>Advice is AI-generated and may be inaccurate. Confirm important crop, pest, and chemical decisions with a local agricultural extension officer.</p></div>
              <div className="assistant-messages" aria-live="polite" aria-label="Conversation">
                {!chatMessages.length && <div className="assistant-welcome"><span className="assistant-orb" aria-hidden="true">✧</span><h3>How can I help with your farm?</h3><p>I can use your crop plan and current inventory to make answers more relevant.</p><div className="assistant-prompts"><button type="button" onClick={() => setChatInput("Which crops are coming up for harvest soon?")}>What harvests are coming up?</button><button type="button" onClick={() => setChatInput("Which inventory items should I restock first?")}>What should I restock?</button></div></div>}
                {chatMessages.map((message, index) => <div className={`assistant-message ${message.role}`} key={`${message.role}-${index}`}><span className="assistant-message-label">{message.role === "user" ? "YOU" : "FARM ASSISTANT"}</span><p>{message.content}</p></div>)}
                {assistantLoading && <div className="assistant-message assistant"><span className="assistant-message-label">FARM ASSISTANT</span><p className="assistant-thinking">Thinking…</p></div>}
                {assistantError && <p className="assistant-error" role="alert">{assistantError}</p>}
                <div ref={chatEndRef} />
              </div>
              <form className="assistant-form" onSubmit={askAssistant}>
                <label className="visually-hidden" htmlFor="assistant-question">Ask your farm assistant</label>
                <textarea id="assistant-question" rows={2} maxLength={2000} value={chatInput} onChange={(event) => setChatInput(event.target.value)} placeholder="Ask a question about your farm..." disabled={assistantLoading} />
                <div><small>Your farm data is sent to OpenAI to answer your question.</small><button className="farmer-action" type="submit" disabled={assistantLoading || !chatInput.trim()}>{assistantLoading ? "Thinking…" : "Ask assistant"} <span aria-hidden="true">↗</span></button></div>
              </form>
            </section>
          )}

          <footer className="farmer-footer"><span>FarmConnect farmer tools</span><a href="/">Back to marketplace <span aria-hidden="true">↗</span></a></footer>
        </div>
      </section>
    </main>
  );
}

function OrderTable({
  orders,
  onStatusChange,
  compact = false,
}: {
  orders: FarmOrder[];
  onStatusChange: (id: string, status: FarmOrder["status"]) => void;
  compact?: boolean;
}) {
  return (
    <div className="table-scroll">
      <table className="farmer-table">
        <thead><tr><th>Order</th><th>Buyer</th><th>Produce</th><th>Quantity</th><th>Total</th><th>Status</th></tr></thead>
        <tbody>
          {orders.map((order) => (
            <tr key={order.id}>
              <td><strong>{order.id}</strong></td>
              <td>{order.buyer}</td>
              <td>{order.produce}</td>
              <td>{order.quantity} {order.unit}</td>
              <td>{formatCurrency(order.total)}</td>
              <td>
                {compact ? <span className={`status-chip status-${order.status === "New" ? "new" : order.status === "Complete" ? "complete" : "progress"}`}>{order.status}</span> : (
                  <select className="order-status-select" value={order.status} onChange={(event) => { if (isOrderStatus(event.target.value)) onStatusChange(order.id, event.target.value); }} aria-label={`Update status for order ${order.id}`}>
                    {(["New", "Preparing", "Ready for pickup", "Complete"] as const).map((status) => <option key={status} value={status}>{status}</option>)}
                  </select>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
