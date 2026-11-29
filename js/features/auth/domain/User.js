export class User {
  constructor(uid, email, displayName, role = 'client') {
    this.uid = uid;
    this.email = email;
    this.displayName = displayName;
    this.role = role;
  }

  get isAdmin() {
    return this.role === 'admin';
  }
}
