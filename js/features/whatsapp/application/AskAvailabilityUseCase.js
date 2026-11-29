export class AskAvailabilityUseCase {
  /**
   * @param {import('../domain/MessageSender.js').MessageSender} messageSender
   * @param {string} phoneNumber E.164-style digits, no "+" (e.g. "573001234567")
   */
  constructor(messageSender, phoneNumber) {
    this.messageSender = messageSender;
    this.phoneNumber = phoneNumber;
  }

  /**
   * Asks the distributor whether the units that ran out can still be supplied.
   * @param {string} customerName
   * @param {{ name: string, requested: number, available: number }[]} shortages
   */
  execute(customerName, shortages) {
    const lines = shortages.map(
      (s) => `• ${s.name}: necesito ${s.requested}, la app indica ${s.available ? `solo ${s.available}` : 'agotado'}`
    );
    const message = [
      `Hola, soy ${customerName}.`,
      'Quería hacer un pedido, pero la app indica que no hay suficiente disponibilidad de:',
      ...lines,
      '',
      '¿Me pueden confirmar si es posible conseguir esas unidades?',
    ].join('\n');
    this.messageSender.send(this.phoneNumber, message);
  }
}
