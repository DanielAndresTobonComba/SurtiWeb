export class RequestPasswordResetUseCase {
  /** @param {import('../domain/UserRepository.js').UserRepository} userRepository */
  constructor(userRepository) {
    this.userRepository = userRepository;
  }

  async execute(email) {
    if (!email) {
      throw new Error('Ingresa tu correo');
    }
    await this.userRepository.sendPasswordReset(email);
  }
}
