import nodemailer from "nodemailer";

type EmailResult = {
  data: unknown;
  error: Error | null;
};

type EmailContent = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

const TRACKING_PAGE_URL =
  process.env.NEXT_PUBLIC_TRACKING_URL ||
  "https://fedextracking.site.je/";

function getEmailConfig() {
  const user = process.env.GMAIL_USER;
  const password = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, "");

  if (!user || !password) {
    throw new Error(
      "Gmail SMTP is not configured. Check GMAIL_USER and GMAIL_APP_PASSWORD."
    );
  }

  return { user, password };
}

async function sendEmail({
  to,
  subject,
  html,
  text,
}: EmailContent): Promise<EmailResult> {
  try {
    const { user, password } = getEmailConfig();

    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: {
        user,
        pass: password,
      },
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000,
    });

    const result = await transporter.sendMail({
      from: {
        name: "FedEx Delivery Notifications",
        address: user,
      },
      to,
      replyTo: user,
      subject,
      html,
      text,
      disableFileAccess: true,
      disableUrlAccess: true,
    });

    console.info("Email accepted by SMTP server:", {
      messageId: result.messageId,
      accepted: result.accepted.length,
      rejected: result.rejected.length,
    });

    return {
      data: result,
      error: null,
    };
  } catch (error) {
    const emailError =
      error instanceof Error
        ? error
        : new Error("Unable to send email.");

    const smtpError = error as {
      code?: string;
      responseCode?: number;
      command?: string;
    };

    console.error("Gmail SMTP delivery error:", {
      message: emailError.message,
      code: smtpError.code,
      responseCode: smtpError.responseCode,
      command: smtpError.command,
    });

    return {
      data: null,
      error: emailError,
    };
  }
}

function escapeHtml(value: string): string {
  return String(value).replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };

    return entities[character];
  });
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date);
}

function emailLayout(content: string): string {
  const trackingUrl = escapeHtml(TRACKING_PAGE_URL);

  return `
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>FedEx Delivery Notification</title>
      </head>

      <body style="
        margin:0;
        padding:0;
        background-color:#f4f5f7;
        font-family:Arial,Helvetica,sans-serif;
        color:#242424;
      ">

        <table
          role="presentation"
          width="100%"
          cellspacing="0"
          cellpadding="0"
          border="0"
          style="background-color:#f4f5f7;padding:24px 12px;"
        >
          <tr>
            <td align="center">

              <table
                role="presentation"
                width="600"
                cellspacing="0"
                cellpadding="0"
                border="0"
                style="
                  width:100%;
                  max-width:600px;
                  background-color:#ffffff;
                  border:1px solid #e5e7eb;
                "
              >

                <tr>
                  <td style="
                    padding:24px 28px;
                    background-color:#263b80;
                    color:#ffffff;
                  ">
                    <h1 style="
                      margin:0;
                      font-size:23px;
                      font-weight:700;
                    ">
                      FedEx Delivery
                    </h1>

                    <p style="
                      margin:7px 0 0;
                      font-size:13px;
                      color:#e7eaf5;
                    ">
                      Shipment Notifications
                    </p>
                  </td>
                </tr>

                <tr>
                  <td style="
                    padding:28px;
                    font-size:15px;
                    line-height:1.7;
                    color:#333333;
                  ">
                    ${content}

                    <div style="text-align:center;margin:30px 0;">
                      <a
                        href="${trackingUrl}"
                        target="_blank"
                        rel="noopener noreferrer"
                        style="
                          display:inline-block;
                          padding:14px 26px;
                          background-color:#263b80;
                          color:#ffffff;
                          text-decoration:none;
                          font-size:14px;
                          font-weight:bold;
                          border-radius:4px;
                        "
                      >
                        Open Shipment Tracking
                      </a>
                    </div>

                    <p style="
                      font-size:12px;
                      line-height:1.6;
                      color:#666666;
                    ">
                      If the button does not work, copy this address
                      into your browser:
                      <br />
                      <a href="${trackingUrl}">
                        ${trackingUrl}
                      </a>
                    </p>

                  </td>
                </tr>

                <tr>
                  <td style="
                    padding:20px 28px;
                    background-color:#f8f9fb;
                    border-top:1px solid #e5e7eb;
                  ">
                    <p style="
                      margin:0 0 9px;
                      font-size:12px;
                      line-height:1.6;
                      color:#666666;
                    ">
                      This notification was generated by the
                      independent FedEx Delivery platform. It is not
                      affiliated with or endorsed by FedEx Corporation.
                    </p>

                    <p style="
                      margin:0;
                      font-size:12px;
                      color:#777777;
                    ">
                      Please do not reply directly to this
                      automated notification.
                    </p>

                    <p style="
                      margin:12px 0 0;
                      font-size:12px;
                      color:#777777;
                    ">
                      © ${new Date().getFullYear()} FedEx Delivery.
                    </p>
                  </td>
                </tr>

              </table>

            </td>
          </tr>
        </table>

      </body>
    </html>
  `;
}

// 1. Shipment status notification

export async function sendShipmentStatusEmail({
  recipientEmail,
  recipientName,
  trackingNumber,
  status,
  description,
  location,
}: {
  recipientEmail: string;
  recipientName: string;
  trackingNumber: string;
  status: string;
  description: string;
  location: string;
}) {
  const safeName = escapeHtml(recipientName);
  const safeTracking = escapeHtml(trackingNumber);
  const safeStatus = escapeHtml(status);
  const safeDescription = escapeHtml(description);
  const safeLocation = escapeHtml(location);

  const html = emailLayout(`
    <p style="margin:0 0 18px;font-size:15px;">
      Hello ${safeName},
    </p>

    <h2 style="
      margin:0 0 12px;
      font-size:21px;
      color:#263b80;
    ">
      Shipment Status Update
    </h2>

    <p style="font-size:14px;line-height:1.7;color:#444444;">
      There is a new update associated with your shipment record.
    </p>

    <table
      role="presentation"
      width="100%"
      cellspacing="0"
      cellpadding="0"
      style="
        margin-top:20px;
        background:#f8f9fb;
        border:1px solid #e5e7eb;
      "
    >
      <tr>
        <td style="padding:18px;">

          <p style="margin:0 0 8px;font-size:12px;color:#666666;">
            TRACKING NUMBER
          </p>

          <p style="
            margin:0 0 18px;
            font-size:17px;
            font-weight:bold;
            color:#222222;
          ">
            ${safeTracking}
          </p>

          <p style="margin:0 0 8px;font-size:12px;color:#666666;">
            CURRENT STATUS
          </p>

          <p style="
            margin:0 0 18px;
            font-size:16px;
            font-weight:bold;
            color:#263b80;
          ">
            ${safeStatus}
          </p>

          <p style="margin:0 0 8px;font-size:12px;color:#666666;">
            LOCATION
          </p>

          <p style="margin:0 0 18px;font-size:14px;color:#222222;">
            ${safeLocation}
          </p>

          <p style="margin:0 0 8px;font-size:12px;color:#666666;">
            UPDATE DETAILS
          </p>

          <p style="
            margin:0;
            font-size:14px;
            line-height:1.6;
            color:#222222;
          ">
            ${safeDescription}
          </p>

        </td>
      </tr>
    </table>

    <p style="font-size:14px;line-height:1.6;color:#555555;">
      Visit the tracking page to view the latest information
      associated with this shipment.
    </p>
  `);

  const text = `
Hello ${recipientName},

There is a new update associated with your shipment record.

Tracking Number: ${trackingNumber}
Current Status: ${status}
Location: ${location}
Update Details: ${description}

Open shipment tracking:
${TRACKING_PAGE_URL}

This notification was generated by the independent FedEx Delivery platform. It is not affiliated with or endorsed by FedEx Corporation.

FedEx Delivery Notifications
  `.trim();

  return sendEmail({
    to: recipientEmail,
    subject: `Shipment status update - ${trackingNumber}`,
    html,
    text,
  });
}

// 2. Recipient shipment notification

export async function sendShipmentCreatedEmail({
  recipientEmail,
  recipientName,
  senderName,
  trackingNumber,
  serviceName,
  estimatedDelivery,
  shippingPrice,
}: {
  recipientEmail: string;
  recipientName: string;
  senderName: string;
  trackingNumber: string;
  serviceName: string;
  estimatedDelivery: Date;
  shippingPrice: string;
}) {
  const safeName = escapeHtml(recipientName);
  const safeSender = escapeHtml(senderName);
  const safeTracking = escapeHtml(trackingNumber);
  const safeService = escapeHtml(serviceName);
  const safePrice = escapeHtml(shippingPrice);
  const deliveryDate = formatDate(estimatedDelivery);

  const html = emailLayout(`
    <p style="margin:0 0 18px;font-size:15px;">
      Hello ${safeName},
    </p>

    <h2 style="
      margin:0 0 12px;
      font-size:21px;
      color:#263b80;
    ">
      Shipment Registration Notification
    </h2>

    <p style="font-size:14px;line-height:1.7;color:#444444;">
      A shipment record has been created with your details
      as the recipient.
    </p>

    <table
      role="presentation"
      width="100%"
      cellspacing="0"
      cellpadding="0"
      style="
        margin-top:20px;
        background:#f8f9fb;
        border:1px solid #e5e7eb;
      "
    >
      <tr>
        <td style="padding:18px;">

          <p style="margin:0 0 8px;font-size:12px;color:#666666;">
            TRACKING NUMBER
          </p>

          <p style="
            margin:0 0 18px;
            font-size:17px;
            font-weight:bold;
            color:#222222;
          ">
            ${safeTracking}
          </p>

          <p style="margin:0 0 8px;font-size:12px;color:#666666;">
            SENDER
          </p>

          <p style="margin:0 0 18px;font-size:14px;color:#222222;">
            ${safeSender}
          </p>

          <p style="margin:0 0 8px;font-size:12px;color:#666666;">
            SHIPPING SERVICE
          </p>

          <p style="margin:0 0 18px;font-size:14px;color:#222222;">
            ${safeService}
          </p>

          <p style="margin:0 0 8px;font-size:12px;color:#666666;">
            SHIPPING PRICE
          </p>

          <p style="margin:0 0 18px;font-size:14px;color:#222222;">
            ${safePrice}
          </p>

          <p style="margin:0 0 8px;font-size:12px;color:#666666;">
            ESTIMATED DELIVERY
          </p>

          <p style="margin:0;font-size:14px;color:#222222;">
            ${escapeHtml(deliveryDate)}
          </p>

        </td>
      </tr>
    </table>

    <p style="font-size:13px;line-height:1.6;color:#666666;">
      The estimated delivery date is an application estimate
      and may change.
    </p>
  `);

  const text = `
Hello ${recipientName},

A shipment record has been created with your details as the recipient.

Tracking Number: ${trackingNumber}
Sender: ${senderName}
Shipping Service: ${serviceName}
Shipping Price: ${shippingPrice}
Estimated Delivery: ${deliveryDate}

Open shipment tracking:
${TRACKING_PAGE_URL}

This notification was generated by the independent FedEx Delivery platform. It is not affiliated with or endorsed by FedEx Corporation.

FedEx Delivery Notifications
  `.trim();

  return sendEmail({
    to: recipientEmail,
    subject: `Shipment notification - ${trackingNumber}`,
    html,
    text,
  });
}

// 3. Sender shipment confirmation

export async function sendSenderShipmentConfirmationEmail({
  senderEmail,
  senderName,
  recipientName,
  trackingNumber,
  serviceName,
  estimatedDelivery,
  shippingPrice,
}: {
  senderEmail: string;
  senderName: string;
  recipientName: string;
  trackingNumber: string;
  serviceName: string;
  estimatedDelivery: Date;
  shippingPrice: string;
}) {
  const safeName = escapeHtml(senderName);
  const safeRecipient = escapeHtml(recipientName);
  const safeTracking = escapeHtml(trackingNumber);
  const safeService = escapeHtml(serviceName);
  const safePrice = escapeHtml(shippingPrice);
  const deliveryDate = formatDate(estimatedDelivery);

  const html = emailLayout(`
    <p style="margin:0 0 18px;font-size:15px;">
      Hello ${safeName},
    </p>

    <h2 style="
      margin:0 0 12px;
      font-size:21px;
      color:#263b80;
    ">
      Shipment Registration Confirmation
    </h2>

    <p style="font-size:14px;line-height:1.7;color:#444444;">
      Your shipment record has been successfully created
      in the FedEx Delivery platform.
    </p>

    <table
      role="presentation"
      width="100%"
      cellspacing="0"
      cellpadding="0"
      style="
        margin-top:20px;
        background:#f8f9fb;
        border:1px solid #e5e7eb;
      "
    >
      <tr>
        <td style="padding:18px;">

          <p style="margin:0 0 8px;font-size:12px;color:#666666;">
            TRACKING NUMBER
          </p>

          <p style="
            margin:0 0 18px;
            font-size:17px;
            font-weight:bold;
            color:#222222;
          ">
            ${safeTracking}
          </p>

          <p style="margin:0 0 8px;font-size:12px;color:#666666;">
            RECIPIENT
          </p>

          <p style="margin:0 0 18px;font-size:14px;color:#222222;">
            ${safeRecipient}
          </p>

          <p style="margin:0 0 8px;font-size:12px;color:#666666;">
            SHIPPING SERVICE
          </p>

          <p style="margin:0 0 18px;font-size:14px;color:#222222;">
            ${safeService}
          </p>

          <p style="margin:0 0 8px;font-size:12px;color:#666666;">
            SHIPPING PRICE
          </p>

          <p style="margin:0 0 18px;font-size:14px;color:#222222;">
            ${safePrice}
          </p>

          <p style="margin:0 0 8px;font-size:12px;color:#666666;">
            ESTIMATED DELIVERY
          </p>

          <p style="margin:0;font-size:14px;color:#222222;">
            ${escapeHtml(deliveryDate)}
          </p>

        </td>
      </tr>
    </table>

    <p style="font-size:13px;line-height:1.6;color:#666666;">
      The estimated delivery date is an application estimate.
      This confirmation records activity within the platform
      and does not itself confirm physical carrier collection.
    </p>

    <p style="font-size:14px;line-height:1.6;color:#555555;">
      Thank you for using FedEx Delivery.
    </p>
  `);

  const text = `
Hello ${senderName},

Your shipment record has been successfully created in the FedEx Delivery platform.

Tracking Number: ${trackingNumber}
Recipient: ${recipientName}
Shipping Service: ${serviceName}
Shipping Price: ${shippingPrice}
Estimated Delivery: ${deliveryDate}

Open shipment tracking:
${TRACKING_PAGE_URL}

This confirmation records activity within the independent FedEx Delivery platform. It is not affiliated with or endorsed by FedEx Corporation and does not itself confirm physical carrier collection.

Thank you for using FedEx Delivery.
  `.trim();

  return sendEmail({
    to: senderEmail,
    subject: `Shipment registration confirmation - ${trackingNumber}`,
    html,
    text,
  });
}