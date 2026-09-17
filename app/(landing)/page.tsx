import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Home Page",
  description:
    "Bienvenido a nuestra página de inicio. Descubre nuestros servicios y productos."
})

export default function ServicesPage() {
  return (
    <main>
      <h1>Inicio</h1>
      <p>
        Bienvenido a nuestra página de inicio. Aquí encontrarás información
        sobre Many IA
      </p>
    </main>
  )
}
