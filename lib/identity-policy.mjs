/** Only an explicitly configured Clerk identity or verified email may bootstrap administration. */
export function registrationPolicy(identity, bootstrapId, bootstrapEmail) {
  const primary = identity?.primaryEmailAddress;
  if (!identity?.id || !primary?.emailAddress || primary.verification?.status !== 'verified') return null;
  const email = primary.emailAddress.toLowerCase();
  const configuredEmail = bootstrapEmail?.trim().toLowerCase();
  const administrator = Boolean(
    (bootstrapId && identity.id === bootstrapId) ||
    (configuredEmail && email === configuredEmail)
  );
  return { email, rol: administrator ? 'administrador' : 'socio', activo: administrator };
}
