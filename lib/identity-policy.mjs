/** Only an explicitly configured Clerk identity may bootstrap administration. */
export function registrationPolicy(identity, bootstrapId) {
  const primary = identity?.primaryEmailAddress;
  if (!identity?.id || !primary?.emailAddress || primary.verification?.status !== 'verified') return null;
  const administrator = Boolean(bootstrapId && identity.id === bootstrapId);
  return { email: primary.emailAddress.toLowerCase(), rol: administrator ? 'administrador' : 'socio', activo: administrator };
}
