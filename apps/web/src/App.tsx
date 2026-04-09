import { useMemo, useState } from "react";
import { supabase } from "./lib/supabase";

type DashboardMode = "user" | "admin";

const statsByMode: Record<DashboardMode, { title: string; value: string }[]> = {
  user: [
    { title: "Meals Left", value: "22" },
    { title: "Active Plan", value: "Regular" },
    { title: "Next Delivery", value: "Today Dinner" },
    { title: "This Month Orders", value: "18" }
  ],
  admin: [
    { title: "Total Users", value: "1,284" },
    { title: "Active Subscriptions", value: "943" },
    { title: "Revenue (INR)", value: "4,85,200" },
    { title: "Payments Today", value: "73" }
  ]
};

const userOrders = [
  { day: "2026-04-09", slot: "Lunch", units: 1, status: "Placed" },
  { day: "2026-04-09", slot: "Dinner", units: 1, status: "Placed" },
  { day: "2026-04-10", slot: "Both", units: 2, status: "Placed" }
];

const adminPayments = [
  { orderId: "order_P001", amount: "INR 1,999", status: "Captured" },
  { orderId: "order_P002", amount: "INR 899", status: "Captured" },
  { orderId: "order_P003", amount: "INR 599", status: "Created" }
];

function App() {
  const [mode, setMode] = useState<DashboardMode>("user");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [message, setMessage] = useState("Login with phone OTP to continue.");
  const [apiToken, setApiToken] = useState("");
  const cards = useMemo(() => statsByMode[mode], [mode]);

  async function sendOtp() {
    const { error } = await supabase.auth.signInWithOtp({ phone });
    if (error) {
      setMessage(error.message);
      return;
    }
    setOtpSent(true);
    setMessage("OTP sent successfully.");
  }

  async function verifyOtp() {
    const { error } = await supabase.auth.verifyOtp({
      phone,
      token: otp,
      type: "sms"
    });
    if (error) {
      setMessage(error.message);
      return;
    }
    const { data } = await supabase.auth.getSession();
    setApiToken(data.session?.access_token ?? "");
    setMessage("Login successful.");
  }

  async function startCheckout() {
    const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/subscriptions/checkout`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiToken}`
      },
      body: JSON.stringify({ planType: "regular" })
    });
    if (!response.ok) {
      setMessage("Checkout initialization failed.");
      return;
    }
    const payload = (await response.json()) as { orderId: string };
    setMessage(`Checkout created: ${payload.orderId}. Open Razorpay widget using this order id.`);
  }

  async function placeBothOrder() {
    const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/orders`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiToken}`
      },
      body: JSON.stringify({
        subscriptionId: "00000000-0000-0000-0000-000000000000",
        orderDate: new Date().toISOString().slice(0, 10),
        slot: "both"
      })
    });
    if (!response.ok) {
      setMessage("Order placement failed (update subscriptionId from active subscription).");
      return;
    }
    setMessage("Order placed for both slots (2 meals deducted).");
  }

  return (
    <div className="appShell">
      <aside className="glassSidebar">
        <h1>TiffinFlow</h1>
        <button className={mode === "user" ? "active" : ""} onClick={() => setMode("user")}>
          User Dashboard
        </button>
        <button className={mode === "admin" ? "active" : ""} onClick={() => setMode("admin")}>
          Admin Dashboard
        </button>
      </aside>

      <main className="contentArea">
        <header className="glassTopBar">
          <div>
            <h2>{mode === "user" ? "Welcome Back, Customer" : "Admin Control Center"}</h2>
            <p>Glassmorphism dashboard layout for tiffin ordering and operations.</p>
          </div>
        </header>

        <section className="statGrid">
          {cards.map((card) => (
            <article key={card.title} className="glassCard">
              <h3>{card.title}</h3>
              <p>{card.value}</p>
            </article>
          ))}
        </section>

        <section className="contentGrid">
          <article className="glassPanel">
            <h3>Phone OTP Login</h3>
            <p>{message}</p>
            <input
              className="glassInput"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="+91xxxxxxxxxx"
            />
            {!otpSent ? (
              <button className="glassButton" onClick={sendOtp}>
                Send OTP
              </button>
            ) : (
              <>
                <input
                  className="glassInput"
                  value={otp}
                  onChange={(event) => setOtp(event.target.value)}
                  placeholder="Enter OTP"
                />
                <button className="glassButton" onClick={verifyOtp}>
                  Verify OTP
                </button>
              </>
            )}
          </article>
          <article className="glassPanel">
            <h3>{mode === "user" ? "Place Daily Order" : "Manage Plans, Users, Payments"}</h3>
            <p>
              {mode === "user"
                ? "Choose lunch, dinner, or both and track meal balance in real time."
                : "Review users, pricing, roles, and payment records from the dashboard."}
            </p>
            {mode === "user" && (
              <>
                <button className="glassButton" onClick={startCheckout}>
                  Start Razorpay Checkout
                </button>
                <button className="glassButton secondary" onClick={placeBothOrder}>
                  Place Both-Slot Order
                </button>
              </>
            )}
          </article>
        </section>

        <section className="contentGrid">
          <article className="glassPanel">
            <h3>{mode === "user" ? "Order History" : "Recent Payments"}</h3>
            <table className="glassTable">
              <thead>
                <tr>
                  <th>{mode === "user" ? "Date" : "Order Id"}</th>
                  <th>{mode === "user" ? "Slot" : "Amount"}</th>
                  <th>{mode === "user" ? "Meals" : "Status"}</th>
                </tr>
              </thead>
              <tbody>
                {mode === "user" &&
                  userOrders.map((row) => (
                    <tr key={`${row.day}-${row.slot}`}>
                      <td>{row.day}</td>
                      <td>{row.slot}</td>
                      <td>{row.units}</td>
                    </tr>
                  ))}
                {mode === "admin" &&
                  adminPayments.map((row) => (
                    <tr key={row.orderId}>
                      <td>{row.orderId}</td>
                      <td>{row.amount}</td>
                      <td>{row.status}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </article>
          <article className="glassPanel">
            <h3>{mode === "user" ? "Plan Summary" : "Plan Management Snapshot"}</h3>
            <p>
              {mode === "user"
                ? "Current plan: Regular, duration 30 days, meals left 22."
                : "starter, regular, family, and one_time plans are configurable with price, meals, and duration."}
            </p>
          </article>
        </section>
      </main>
    </div>
  );
}

export default App;
