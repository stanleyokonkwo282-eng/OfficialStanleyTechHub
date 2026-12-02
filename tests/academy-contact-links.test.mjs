import test from "node:test";
import assert from "node:assert/strict";
import { academyContactMessage, academyEmailHref, academyWhatsAppHref } from "../src/utils/academyContactLinks.js";

test("Academy contact messages identify the website source and preserve the topic", () => {
  const message = academyContactMessage("certificate payment support");
  assert.match(message, /found you through Creators Hub Academy/i);
  assert.match(message, /certificate payment support/i);
  assert.match(academyContactMessage(), /about \[topic\]\.\s*$/);
});

test("WhatsApp links prefill the Academy source message", () => {
  const url = new URL(academyWhatsAppHref("exam result"));
  assert.equal(url.origin + url.pathname, "https://wa.me/2348134438808");
  assert.match(url.searchParams.get("text"), /Creators Hub Academy/i);
  assert.match(url.searchParams.get("text"), /exam result/i);
});

test("Email links prefill a branded subject and message", () => {
  const url = new URL(academyEmailHref("course support"));
  assert.equal(url.protocol, "mailto:");
  assert.equal(url.pathname, "support@creatorshubacademy.com");
  assert.match(url.searchParams.get("subject"), /Creators Hub Academy/i);
  assert.match(url.searchParams.get("body"), /found you through Creators Hub Academy/i);
  assert.match(url.searchParams.get("body"), /course support/i);
});
