export function registrationPolicy(
  identity: {id: string; primaryEmailAddress?: {emailAddress: string; verification?: {status: string} | null} | null} | null,
  bootstrapId?: string,
  bootstrapEmail?: string
): {email: string; rol: 'administrador' | 'socio'; activo: boolean} | null;
