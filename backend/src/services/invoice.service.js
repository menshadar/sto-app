import { PassThrough } from 'node:stream';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';

const FONT = fileURLToPath(new URL('../../assets/fonts/DejaVuSans.ttf', import.meta.url));
const FONT_BOLD = fileURLToPath(new URL('../../assets/fonts/DejaVuSans-Bold.ttf', import.meta.url));
const money = (n) => `${Number(n).toFixed(2)} грн`;
const fmtDate = (iso) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;

/** Формує PDF-рахунок і записує його у потік res. */
export function writeInvoicePdf(order, parts, res) {
  const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: `Рахунок №${order.id}` } });
  doc.registerFont('r', FONT).registerFont('b', FONT_BOLD);
  // шрифти завантажуємо ДО початку потокової відправки: якщо файлу немає, помилка піде в обробник, а не обірве відповідь
  doc.font('r').font('b');
  doc.pipe(res);

  doc.font('b').fontSize(18).text('AUTOSERVICE PRO', { align: 'left' });
  doc.font('r').fontSize(10).fillColor('#555').text('Станція технічного обслуговування').fillColor('#000');
  doc.moveDown();
  doc.font('b').fontSize(15).text(`Рахунок за надані послуги № ${order.id}`);
  doc.font('r').fontSize(10).text(`Дата оформлення: ${fmtDate(order.created_at)}`);
  doc.text(`Статус оплати: ${order.payment_status === 'paid' ? 'оплачено' : 'не оплачено'}`);
  doc.moveDown();

  doc.font('b').fontSize(11).text('Клієнт');
  doc.font('r').fontSize(10).text(`${order.contact_name}, тел. ${order.contact_phone}${order.contact_email ? ', ' + order.contact_email : ''}`);
  doc.moveDown(0.5);
  doc.font('b').fontSize(11).text('Транспортний засіб');
  doc.font('r').fontSize(10).text(
    `${order.car_model}, держ. номер ${order.license_plate}${order.vin ? ', VIN ' + order.vin : ''}`);
  if (order.work_description) {
    doc.moveDown(0.5);
    doc.font('b').fontSize(11).text('Виконані роботи (опис майстра)');
    doc.font('r').fontSize(10).text(order.work_description);
  }
  doc.moveDown();

  const col = { name: 50, qty: 330, price: 390, sum: 470 };
  const header = () => {
    const y = doc.y;
    doc.font('b').fontSize(10);
    doc.text('Позиція', col.name, y, { width: 270 });
    doc.text('К-сть', col.qty, y, { width: 50 });
    doc.text('Ціна', col.price, y, { width: 70 });
    doc.text('Сума', col.sum, y, { width: 75 });
    doc.moveTo(50, doc.y + 2).lineTo(545, doc.y + 2).stroke();
    doc.moveDown(0.5);
  };
  const row = (name, qty, price) => {
    if (doc.y > 740) { doc.addPage(); header(); }
    const y = doc.y;
    doc.font('r').fontSize(10);
    doc.text(name, col.name, y, { width: 270 });
    const h = doc.y;
    doc.text(String(qty), col.qty, y, { width: 50 });
    doc.text(money(price), col.price, y, { width: 75 });
    doc.text(money(qty * price), col.sum, y, { width: 75 });
    doc.y = h + 4;
  };

  header();
  row(`Послуга: ${order.service_name}`, 1, order.labor_price);
  let total = Number(order.labor_price);
  for (const p of parts) {
    row(`Запчастина: ${p.name}`, p.quantity, p.unit_price);
    total += p.quantity * p.unit_price;
  }
  doc.moveDown();
  doc.font('b').fontSize(13).text(`Загальна сума до оплати: ${money(total)}`, 50, doc.y, { align: 'right', width: 495 });
  doc.end();
  return total;
}

export const calcTotal = (order, parts) =>
  Number(order.labor_price) + parts.reduce((s, p) => s + p.quantity * p.unit_price, 0);

/** PDF-рахунок у пам'яті (для вкладення в лист). */
export function renderInvoiceBuffer(order, parts) {
  return new Promise((resolve, reject) => {
    const sink = new PassThrough();
    const chunks = [];
    sink.on('data', (c) => chunks.push(c));
    sink.on('end', () => resolve(Buffer.concat(chunks)));
    sink.on('error', reject);
    try { writeInvoicePdf(order, parts, sink); } catch (err) { reject(err); }
  });
}
