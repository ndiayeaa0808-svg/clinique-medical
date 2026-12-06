export function FieldError({ id, messages }: { id?: string; messages?: string[] }) {
  if (!messages || messages.length === 0) {
    return null;
  }
  return (
    <p id={id} className="text-destructive text-xs" role="alert">
      {messages[0]}
    </p>
  );
}
