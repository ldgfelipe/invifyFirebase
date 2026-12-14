// Datos estructurados (schema.org) en un solo lugar: escapa "<" para que
// ningún texto de planes o categorías pueda cerrar la etiqueta script.
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(data).replace(/</g, "\\u003c"),
      }}
    />
  );
}
