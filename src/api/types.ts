export type Role = 'agent' | 'admin';

export interface TokenResponse {
  access_token: string;
  token_type: string;
}
