import { billLabel, fmtDateTime } from "../lib/format";
import { useOutlet } from "../lib/outlet";
import type { Order } from "../types";

export default function KOTPreview({ order }: { order: Order }) {
  const { outlet } = useOutlet();
  return (
    <section className="print-sheet">
      <div className="print-center print-bold print-big">KITCHEN ORDER TICKET</div>
      {outlet && <div className="print-center print-small">{outlet.name}</div>}
      <div className="print-center print-bold print-big">{billLabel(order)}</div>
      <div className="print-center print-small">{fmtDateTime(order.created_at)}</div>
      <hr className="print-divider" />
      <div className="print-row"><span>Type</span><span>{order.order_type.replace("_", " ").toUpperCase()}</span></div>
      <div className="print-row"><span>Source</span><span>{order.source.toUpperCase()}</span></div>
      {order.order_type === "delivery" && (
        <>
          {order.customer_name && <div className="print-row"><span>Customer</span><span>{order.customer_name}</span></div>}
          {order.customer_phone && <div className="print-row"><span>Phone</span><span>{order.customer_phone}</span></div>}
          {order.customer_address && <div className="print-bold">Address: {order.customer_address}</div>}
        </>
      )}
      <hr className="print-divider" />

      {order.items.map(item => (
        <div className="print-row print-bold print-big" key={item.id}>
          <span>{item.quantity} ×</span>
          <span>{item.name} {item.size !== "Standard" ? "(" + item.size + ")" : ""}</span>
        </div>
      ))}
    </section>
  );
}
