export class InvalidCredentialsError extends Error {
  readonly code = "INVALID_CREDENTIALS";
  constructor() {
    super("Login ou senha inválidos.");
    this.name = "InvalidCredentialsError";
  }
}

export class InvalidAuthTokenError extends Error {
  readonly code = "INVALID_TOKEN";
  constructor() {
    super("Token de autenticação inválido ou expirado.");
    this.name = "InvalidAuthTokenError";
  }
}

export class WrongCurrentPasswordError extends Error {
  readonly code = "WRONG_CURRENT_PASSWORD";
  constructor() {
    super("Senha atual incorreta.");
    this.name = "WrongCurrentPasswordError";
  }
}

export class WeakPasswordError extends Error {
  readonly code = "WEAK_PASSWORD";
  constructor() {
    super("A nova senha deve ter ao menos 6 caracteres.");
    this.name = "WeakPasswordError";
  }
}

export class InvalidMfaCodeError extends Error {
  readonly code = "INVALID_MFA_CODE";
  constructor() {
    super("Código do autenticador inválido ou expirado.");
    this.name = "InvalidMfaCodeError";
  }
}
