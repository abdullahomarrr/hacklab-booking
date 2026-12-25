import nodemailer from 'nodemailer';
import logger from '../common/logger';

const { EMAIL_USER, EMAIL_PASS } = process.env;

const transporter = EMAIL_USER
  ? nodemailer.createTransport({ service: 'gmail', auth: { user: EMAIL_USER, pass: EMAIL_PASS } })
  : null;

/** Sends an email, or only logs it when no email account is set up, as on a developer's machine. */
export const sendEmail = async (to: string, subject: string, html: string, text: string) => {
  if (!transporter) {
    logger.info(`Email not sent, EMAIL_USER is not set. To ${to}: ${subject}`);
    return;
  }
  await transporter.sendMail({ from: EMAIL_USER, to, subject, html, text });
};
