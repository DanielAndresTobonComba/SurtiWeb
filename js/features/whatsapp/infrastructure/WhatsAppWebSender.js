import { MessageSender } from '../domain/MessageSender.js';

// Adapter: opens WhatsApp Web/App with a prefilled message via the wa.me
// deep link. No backend or WhatsApp Business API credentials required.
export class WhatsAppWebSender extends MessageSender {
  send(phoneNumber, message) {
    const url = `https://wa.me/${phoneNumber}?text=${encodeURIComponent(message)}`;
    // Browsers (mobile ones especially) may block a new window opened after
    // waiting on the network, as happens when the order is validated first.
    // If it was blocked, go to WhatsApp in this tab instead.
    const opened = window.open(url, '_blank');
    if (opened) {
      opened.opener = null;
    } else {
      window.location.href = url;
    }
  }
}
