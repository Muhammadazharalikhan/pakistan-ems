const nodemailer = require('nodemailer');
const logger = require('./logger');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: process.env.SMTP_PORT || 587,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
  tls: { rejectUnauthorized: false }
});

const emailTemplates = {
  welcome: (name, cnic) => ({
    subject: 'Welcome to Pakistan Election Management System | پاکستان الیکشن مینجمنٹ سسٹم میں خوش آمدید',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#0a4f2e;color:#fff;border-radius:12px;overflow:hidden">
        <div style="background:#145a32;padding:30px;text-align:center">
          <img src="https://upload.wikimedia.org/wikipedia/commons/thumb/3/32/Flag_of_Pakistan.svg/200px-Flag_of_Pakistan.svg.png" width="80" style="margin-bottom:10px">
          <h1 style="color:#fff;margin:0">🗳️ Pakistan EMS</h1>
          <p style="color:#90ee90">Election Commission of Pakistan</p>
        </div>
        <div style="padding:30px;background:#fff;color:#333">
          <h2>Dear ${name},</h2>
          <p>Your voter registration has been received successfully.</p>
          <p><strong>CNIC:</strong> ${cnic}</p>
          <p>Your registration is pending NADRA verification. You will receive a confirmation once approved.</p>
          <hr>
          <p dir="rtl" style="font-family:Arial;text-align:right">
            <strong>عزیز ${name}،</strong><br>
            آپ کی ووٹر رجسٹریشن کامیابی سے موصول ہو گئی ہے۔<br>
            آپ کی رجسٹریشن نادرا کی تصدیق کی منتظر ہے۔
          </p>
        </div>
        <div style="background:#145a32;padding:15px;text-align:center;color:#90ee90;font-size:12px">
          Election Commission of Pakistan | پاکستان الیکشن کمیشن<br>
          Constitution Avenue, Islamabad | www.ecp.gov.pk
        </div>
      </div>
    `
  }),

  otpVerification: (otp, purpose) => ({
    subject: 'OTP Verification - Pakistan EMS | اوٹی پی تصدیق',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:500px;margin:0 auto">
        <div style="background:#0a4f2e;padding:20px;text-align:center;border-radius:12px 12px 0 0">
          <h2 style="color:#fff;margin:0">🔐 Verification Code</h2>
        </div>
        <div style="padding:30px;background:#f9f9f9;border-radius:0 0 12px 12px">
          <p>Your OTP for <strong>${purpose}</strong>:</p>
          <div style="background:#0a4f2e;color:#fff;font-size:36px;font-weight:bold;text-align:center;padding:20px;border-radius:8px;letter-spacing:8px">${otp}</div>
          <p style="color:#666;font-size:12px">Valid for 10 minutes. Do not share this code.</p>
          <p dir="rtl" style="color:#666;font-size:12px">یہ کوڈ 10 منٹ کے لیے درست ہے۔ کسی کے ساتھ شیئر نہ کریں۔</p>
        </div>
      </div>
    `
  }),

  voteConfirmation: (receiptHash, electionName) => ({
    subject: 'Vote Cast Successfully - Pakistan EMS | ووٹ کامیابی سے ڈالا گیا',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:500px;margin:0 auto">
        <div style="background:#0a4f2e;padding:20px;text-align:center;border-radius:12px 12px 0 0">
          <h2 style="color:#fff;margin:0">✅ Vote Confirmed</h2>
        </div>
        <div style="padding:30px;background:#f9f9f9">
          <h3>Your vote has been successfully cast!</h3>
          <p><strong>Election:</strong> ${electionName}</p>
          <p><strong>Receipt:</strong> <code>${receiptHash}</code></p>
          <p style="color:#666;font-size:12px">Keep this receipt for audit purposes. Your vote is anonymous and encrypted.</p>
          <p dir="rtl" style="color:#666;font-size:12px">یہ رسید آڈٹ کے لیے محفوظ رکھیں۔ آپ کا ووٹ گمنام اور خفیہ ہے۔</p>
        </div>
      </div>
    `
  }),

  candidateApproval: (name, status, reason) => ({
    subject: `Candidate Registration ${status} - Pakistan EMS`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:500px;margin:0 auto">
        <div style="background:${status === 'APPROVED' ? '#0a4f2e' : '#8B0000'};padding:20px;text-align:center;border-radius:12px 12px 0 0">
          <h2 style="color:#fff;margin:0">${status === 'APPROVED' ? '✅' : '❌'} Candidate ${status}</h2>
        </div>
        <div style="padding:30px;background:#f9f9f9">
          <p>Dear <strong>${name}</strong>,</p>
          <p>Your candidate registration has been <strong>${status}</strong>.</p>
          ${reason ? `<p><strong>Reason:</strong> ${reason}</p>` : ''}
          <p dir="rtl">عزیز ${name}، آپ کی امیدوار رجسٹریشن <strong>${status === 'APPROVED' ? 'منظور' : 'مسترد'}</strong> کر دی گئی ہے۔</p>
        </div>
      </div>
    `
  }),
};

const sendEmail = async (to, templateName, templateData) => {
  try {
    const template = emailTemplates[templateName](...Object.values(templateData));
    await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to,
      subject: template.subject,
      html: template.html,
    });
    logger.info(`Email sent to ${to} | Template: ${templateName}`);
    return true;
  } catch (err) {
    logger.error(`Email failed to ${to}: ${err.message}`);
    return false;
  }
};

module.exports = { sendEmail, emailTemplates };
