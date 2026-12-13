import { billLabel, fmtDateTime } from "../lib/format";
import { useOutlet } from "../lib/outlet";
import { halfRateText, splitTax } from "../lib/tax";
import type { Order, Outlet } from "../types";

// outletOverride is only used by the Settings screen, to show a live sample bill while the owner types.
export default function ReceiptPreview({ order, outletOverride }: { order: Order; outletOverride?: Outlet | null }) {
  const { outlet: saved } = useOutlet();
  const outlet = outletOverride ?? saved;

  const mode = order.tax_mode || "none";
  const tax = Number(order.tax) || 0;
  const rate = Number(order.tax_rate) || 0;
  const half = splitTax(tax);
  const isTaxInvoice = mode === "inclusive" || mode === "exclusive";
  const rows = (cgst: number, sgst: number) => (
    <>
      <div className="print-row"><span>CGST {halfRateText(rate)}%</span><span>₹{cgst.toFixed(2)}</span></div>
      <div className="print-row"><span>SGST {halfRateText(rate)}%</span><span>₹{sgst.toFixed(2)}</span></div>
    </>
  );

  return (
    <section className="print-sheet">
      <div className="print-center print-bold print-big">PIZZA PEDDLER</div>
      {outlet && <div className="print-center print-bold">{outlet.name.replace(/^Pizza Peddler\s*-\s*/i, "")}</div>}
      {outlet?.legal_name && <div className="print-center print-small">{outlet.legal_name}</div>}
      {outlet?.address && <div className="print-center print-small">{outlet.address}</div>}
      {outlet?.phone && <div className="print-center print-small">Ph: {outlet.phone}</div>}
      {outlet?.gstin && mode !== "none" && <div className="print-center print-small">GSTIN: {outlet.gstin}</div>}
      {outlet?.fssai && <div className="print-center print-small">FSSAI Lic. No: {outlet.fssai}</div>}
      {isTaxInvoice && <div className="print-center print-bold" style={{ marginTop: 3 }}>TAX INVOICE</div>}
      {mode === "composition" && <div className="print-center print-bold" style={{ marginTop: 3 }}>BILL OF SUPPLY</div>}
      <hr className="print-divider" />

      <div className="print-row"><span>Bill No</span><span>{billLabel(order)}</span></div>
      <div className="print-row"><span>Date</span><span>{fmtDateTime(order.created_at)}</span></div>
      <div className="print-row"><span>Payment</span><span>{(order.aggregator || order.payment_mode).toUpperCase()}</span></div>
      {order.staff_name && <div className="print-row"><span>Billed by</span><span>{order.staff_name}</span></div>}
      {order.customer_name && <div className="print-row"><span>Customer</span><span>{order.customer_name}</span></div>}
      {order.customer_phone && <div className="print-row"><span>Phone</span><span>{order.customer_phone}</span></div>}
      {order.customer_address && <div className="print-small"><b>Address:</b> {order.customer_address}</div>}

      <hr className="print-divider" />
      <div className="print-row print-bold"><span>Item</span><span>Qty Amt</span></div>

      {order.items.map(item => (
        <div className="print-row" key={item.id}>
          <span>{item.name} {item.size !== "Standard" ? "(" + item.size[0] + ")" : ""}</span>
          <span>{item.quantity} {Number(item.total_price).toFixed(0)}</span>
        </div>
      ))}

      <hr className="print-divider" />
      <div className="print-row"><span>Subtotal</span><span>₹{Number(order.subtotal).toFixed(2)}</span></div>
      {Number(order.discount) > 0 && <div className="print-row"><span>Discount</span><span>-₹{Number(order.discount).toFixed(2)}</span></div>}
      {mode === "exclusive" && rows(half.cgst, half.sgst)}
      <div className="print-row print-bold print-big"><span>Total</span><span>₹{Number(order.grand_total).toFixed(2)}</span></div>
      {mode === "inclusive" && (
        <>
          <div className="print-small" style={{ marginTop: 3 }}>GST is bill mein shaamil hai (incl. of GST):</div>
          <div className="print-small">
            <div className="print-row"><span>Taxable value</span><span>₹{(Number(order.grand_total) - tax).toFixed(2)}</span></div>
            <div className="print-row"><span>CGST {halfRateText(rate)}%</span><span>₹{half.cgst.toFixed(2)}</span></div>
            <div className="print-row"><span>SGST {halfRateText(rate)}%</span><span>₹{half.sgst.toFixed(2)}</span></div>
          </div>
        </>
      )}
      {mode === "composition" && (
        <div className="print-small" style={{ marginTop: 3 }}>Composition taxable person, not eligible to collect tax on supplies.</div>
      )}
      <hr className="print-divider" />
      <div className="print-center print-small">Thank you. Visit again.</div>
    </section>
  );
}
