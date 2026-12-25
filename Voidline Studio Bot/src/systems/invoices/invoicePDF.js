
import PDFDocument from 'pdfkit';
import { PassThrough } from 'node:stream';

export function createInvoicePDF(invoice, guildName = 'Voidline Studio') {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margins: {
          top: 50,
          bottom: 50,
          left: 50,
          right: 50
        },
        info: {
          Title: `Invoice ${invoice.invoice_number}`,
          Author: guildName
        }
      });

      const stream = new PassThrough();
      const chunks = [];

      stream.on('data', chunk => chunks.push(chunk));
      stream.on('end', () => resolve(Buffer.concat(chunks)));
      stream.on('error', reject);
      doc.on('error', reject);

      doc.pipe(stream);

      const red = '#B0122B';
      const dark = '#252525';
      const muted = '#777777';

      const money = cents => `$${(cents / 100).toFixed(2)}`;

      const statusLabels = {
        paid: 'PAID',
        unpaid: 'UNPAID',
        cancelled: 'CANCELLED'
      };

      doc.fillColor(red)
        .fontSize(25)
        .font('Helvetica-Bold')
        .text(guildName);

      doc.moveDown(0.5);

      doc.fillColor(dark)
        .fontSize(20)
        .text('INVOICE');

      doc.moveDown(0.4);

      doc.fontSize(11)
        .fillColor(muted)
        .font('Helvetica')
        .text(`Invoice Number: ${invoice.invoice_number}`)
        .text(`Date: ${invoice.created_at}`)
        .text(`Status: ${statusLabels[invoice.status] || invoice.status}`);

      if (invoice.order_number) {
        doc.text(`Order Number: ${invoice.order_number}`);
      }

      doc.moveDown(1.5);

      doc.fillColor(dark)
        .font('Helvetica-Bold')
        .fontSize(13)
        .text('CUSTOMER');

      doc.font('Helvetica')
        .fontSize(11)
        .fillColor(muted)
        .text(`Discord ID: ${invoice.customer_id}`);

      doc.moveDown(1.5);

      const tableTop = doc.y;
      const col = {
        name: 50,
        quantity: 300,
        price: 380,
        total: 470
      };

      doc.fillColor(red)
        .rect(50, tableTop, 495, 30)
        .fill();

      doc.fillColor('#FFFFFF')
        .font('Helvetica-Bold')
        .fontSize(10)
        .text('ITEM', col.name + 8, tableTop + 10)
        .text('QTY', col.quantity, tableTop + 10)
        .text('PRICE', col.price, tableTop + 10)
        .text('TOTAL', col.total, tableTop + 10);

      let y = tableTop + 40;

      doc.font('Helvetica').fontSize(10);

      for (const item of invoice.items) {
        if (y > 680) {
          doc.addPage();
          y = 50;
        }

        doc.fillColor(dark)
          .text(item.product_name, col.name + 8, y, { width: 220 })
          .text(String(item.quantity), col.quantity, y)
          .text(money(item.unit_price_cents), col.price, y)
          .text(money(item.total_cents), col.total, y);

        y += 30;
      }

      y += 15;

      if (y > 650) {
        doc.addPage();
        y = 50;
      }

      doc.moveTo(50, y)
        .lineTo(545, y)
        .strokeColor('#DDDDDD')
        .stroke();

      y += 20;

      doc.fillColor(muted)
        .fontSize(11)
        .text('Subtotal:', 350, y);

      doc.fillColor(dark)
        .text(money(invoice.subtotal_cents), 455, y);

      y += 22;

      doc.fillColor(muted).text('Discount:', 350, y);
      doc.fillColor(dark).text(money(invoice.discount_cents), 455, y);

      y += 28;

      doc.fillColor(red)
        .font('Helvetica-Bold')
        .fontSize(15)
        .text('TOTAL:', 350, y);

      doc.text(money(invoice.total_cents), 455, y);

      y += 45;

      if (invoice.payment_method) {
        doc.fillColor(dark)
          .font('Helvetica-Bold')
          .fontSize(12)
          .text('PAYMENT METHOD', 50, y);

        doc.font('Helvetica')
          .fontSize(11)
          .fillColor(muted)
          .text(invoice.payment_method, 55, y + 22);

        y += 55;
      }

      if (invoice.notes) {
        if (y > 680) {
          doc.addPage();
          y = 50;
        }

        doc.fillColor(dark)
          .font('Helvetica-Bold')
          .fontSize(11)
          .text('NOTES', 50, y);

        doc.font('Helvetica')
          .fontSize(10)
          .fillColor(muted)
          .text(invoice.notes, 50, y + 20, { width: 490 });
      }

      doc.fontSize(9)
        .fillColor(muted)
        .text(
          'Thank you for your business - Voidline Studio',
          50,
          770,
          { width: 495, align: 'center' }
        );

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
}
