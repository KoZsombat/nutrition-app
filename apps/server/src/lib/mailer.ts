import nodemailer from "nodemailer";
import { env } from "../config/env.js";

const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_SECURE,
  auth: env.SMTP_USER
    ? { user: env.SMTP_USER, pass: env.SMTP_PASS }
    : undefined,
});

type MailRecipient = { email: string; name?: string | null };

export async function sendEmail({
  to,
  subject,
  html,
  text,
}: {
  to: string;
  subject: string;
  html: string;
  text: string;
}) {
  await transporter.sendMail({
    from: env.EMAIL_FROM,
    to,
    subject,
    html,
    text,
  });
}

export async function sendVerificationMail(user: MailRecipient, url: string) {
  try {
    await sendEmail({
      to: user.email,
      subject: "Verify your email address",
      text: `Hi ${user.name ?? ""},\n\nVerify your email address by opening this link:\n${url}\n\nIf you didn't create an account, you can ignore this email.`,
      html: `<p>Hi ${user.name ?? ""},</p><p>Verify your email address by clicking the link below:</p><p><a href="${url}">Verify email</a></p><p>If you didn't create an account, you can ignore this email.</p>`,
    });
  } catch (error) {
    console.error("Failed to send verification email", error);
  }
}

export async function sendPasswordResetMail(user: MailRecipient, url: string) {
  try {
    await sendEmail({
      to: user.email,
      subject: "Reset your password",
      text: `Hi ${user.name ?? ""},\n\nReset your password by opening this link:\n${url}\n\nIf you didn't request a password reset, you can ignore this email.`,
      html: `<p>Hi ${user.name ?? ""},</p><p>Reset your password by clicking the link below:</p><p><a href="${url}">Reset password</a></p><p>If you didn't request a password reset, you can ignore this email.</p>`,
    });
  } catch (error) {
    console.error("Failed to send password reset email", error);
  }
}
