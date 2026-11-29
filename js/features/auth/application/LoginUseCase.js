export class LoginUseCase {
  /**
   * @param {import('../domain/UserRepository.js').UserRepository} userRepository
   * @param {import('../domain/LoginThrottle.js').LoginThrottle} loginThrottle
   */
  constructor(userRepository, loginThrottle) {
    this.userRepository = userRepository;
    this.loginThrottle = loginThrottle;
  }

  async execute(email, password) {
    if (!email || !password) {
      throw new Error('Ingresa correo y contraseña');
    }
    const lockedMs = this.loginThrottle.remainingLockMs(email);
    if (lockedMs > 0) {
      const minutes = Math.ceil(lockedMs / 60_000);
      throw new Error(`Demasiados intentos fallidos. Espera ${minutes} ${minutes === 1 ? 'minuto' : 'minutos'} o usa "¿Olvidaste tu contraseña?".`);
    }
    const user = await this.userRepository.findByCredentials(email, password);
    if (!user) {
      const left = this.loginThrottle.recordFailure(email);
      if (this.loginThrottle.remainingLockMs(email) > 0) {
        throw new Error('Demasiados intentos fallidos. Por seguridad, espera unos minutos o usa "¿Olvidaste tu contraseña?".');
      }
      throw new Error(left <= 2 ? `Correo o contraseña incorrectos. Te quedan ${left} ${left === 1 ? 'intento' : 'intentos'}.` : 'Correo o contraseña incorrectos');
    }
    this.loginThrottle.reset(email);
    return user;
  }
}
