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
                  border:1px solid #eeecec;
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
                    border-top:1px solid #e4d8e4;
                  ">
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

// Shipment progress tracker for status notification emails

function getShipmentProgress(status: string): string {
  const stages = [
    "Shipment Received",
    "Picked Up",
    "In Transit",
    "At Facility",
    "Out for Delivery",
    "Delivered",
  ];

  const normalizedStatus = status
    .toUpperCase()
    .replace(/[\s-]+/g, "_");

  const statusMap: Record<string, number> = {
    PENDING: 0,
    CONFIRMED: 0,
    PICKED_UP: 1,
    IN_TRANSIT: 2,
    AT_FACILITY: 3,
    OUT_FOR_DELIVERY: 4,
    DELIVERED: 5,
  };

  if (normalizedStatus === "EXCEPTION") {
    return `
      <table role="presentation" width="100%" cellspacing="0"
        cellpadding="0" border="0"
        style="margin:24px 0;background:#fff7ed;border:1px solid #fed7aa;">
        <tr>
          <td style="padding:16px;">
            <p style="margin:0 0 6px;font-size:14px;font-weight:bold;color:#c2410c;">
              Shipment Exception
            </p>
            <p style="margin:0;font-size:13px;line-height:1.6;color:#7c2d12;">
              An exception has been recorded for this shipment.
              Please check the tracking page for further information.
            </p>
          </td>
        </tr>
      </table>
    `;
  }

  if (normalizedStatus === "CANCELLED") {
    return `
      <table role="presentation" width="100%" cellspacing="0"
        cellpadding="0" border="0"
        style="margin:24px 0;background:#fef2f2;border:1px solid #fecaca;">
        <tr>
          <td style="padding:16px;">
            <p style="margin:0 0 6px;font-size:14px;font-weight:bold;color:#b91c1c;">
              Shipment Cancelled
            </p>
            <p style="margin:0;font-size:13px;line-height:1.6;color:#7f1d1d;">
              This shipment record has been marked as cancelled.
            </p>
          </td>
        </tr>
      </table>
    `;
  }

  const currentStage = statusMap[normalizedStatus] ?? 0;

  const stageCells = stages.map((stage, index) => {
    const completed = index < currentStage;
    const current = index === currentStage;

    const background = completed
      ? "#16834a"
      : current
        ? "#f59e0b"
        : "#e5e7eb";

    const numberColor = completed || current ? "#ffffff" : "#6b7280";

    const labelColor = completed || current ? "#263b80" : "#9ca3af";

    const icon = completed ? "&#10003;" : String(index + 1);

    return `
      <td width="16.66%" align="center" valign="top"
        style="padding:0 2px;">
        <table role="presentation" cellspacing="0" cellpadding="0"
          border="0" align="center">
          <tr>
            <td align="center" valign="middle"
              width="28" height="28"
              style="
                width:28px;
                height:28px;
                border-radius:50%;
                background-color:${background};
                color:${numberColor};
                font-size:13px;
                font-weight:bold;
                text-align:center;
                line-height:28px;
              ">
              ${icon}
            </td>
          </tr>
        </table>

        <p style="
          margin:9px 0 0;
          font-size:10px;
          line-height:1.3;
          font-weight:${completed || current ? "bold" : "normal"};
          color:${labelColor};
          text-align:center;
        ">
          ${stage}
        </p>
      </td>
    `;
  }).join("");

  return `
    <table role="presentation" width="100%" cellspacing="0"
      cellpadding="0" border="0"
      style="
        margin:24px 0;
        padding:18px 8px;
        background:#f8f9fb;
        border:1px solid #e5e7eb;
      ">
      <tr>
        <td style="padding:0 8px 18px;">
          <p style="
            margin:0;
            font-size:16px;
            font-weight:bold;
            color:#263b80;
          ">
            Shipment Progress
          </p>
        </td>
      </tr>

      <tr>
        ${stageCells}
      </tr>

      <tr>
        <td colspan="6" style="padding:16px 8px 0;">
          <p style="
            margin:0;
            font-size:11px;
            color:#777777;
            text-align:center;
          ">
            Current stage: ${escapeHtml(
              stages[currentStage]
            )}
          </p>
        </td>
      </tr>
    </table>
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

  const progressSection = getShipmentProgress(status);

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
        border:1px solid #eae3e9;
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

    ${progressSection}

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

Shipment Progress:
${status}

Open shipment tracking:
${TRACKING_PAGE_URL}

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
        border:1px solid #e4dde2;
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
        border:1px solid #efecee;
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


Thank you for using FedEx Delivery.
  `.trim();

  return sendEmail({
    to: senderEmail,
    subject: `Shipment registration confirmation - ${trackingNumber}`,
    html,
    text,
  });
}