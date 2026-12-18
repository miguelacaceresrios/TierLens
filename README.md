<p align="center">
  <img src="docs/banner.png" width="900" alt="TierLens">
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=miguelacaceresr.tierlens"><img src="https://img.shields.io/visual-studio-marketplace/v/miguelacaceresr.tierlens?label=VS%20Code%20Marketplace&color=4ea8ff" alt="VS Code Marketplace"></a>
  <a href="https://marketplace.visualstudio.com/items?itemName=miguelacaceresr.tierlens"><img src="https://img.shields.io/visual-studio-marketplace/i/miguelacaceresr.tierlens?color=3ddc97" alt="Instalaciones"></a>
</p>

<p align="center">
  <b>¿Tienes una lista enorme de cosas por mejorar y no sabes por dónde empezar?</b><br>
  TierLens la convierte en una tierlist S–D para que veas qué hacer primero.
</p>

<p align="center">
  <img src="docs/tablero-botin.jpg" width="900" alt="Tablero de TierLens">
</p>

---

## Empieza en 1 minuto

1. **Crea tu tierlist.** Abre la paleta de comandos (`Ctrl+Shift+P`) y elige **TierLens: Nueva tierlist**.
2. **Llénala.** Escribe tus mejoras a mano o usa **TierLens: Copiar prompt para pedir una tierlist** y pégalo en tu asistente de IA favorito junto con la descripción de tu app.
3. **Ábrela.** Pulsa el ícono de TierLens en la barra del editor o haz clic derecho sobre el archivo y elige **Abrir tierlist**.

> ¿Solo quieres probarla? Crea un archivo que termine en `.tierlist.json` y pega el ejemplo de más abajo.

---

## Qué puedes hacer

- **Arrastrar y soltar** cards entre los tiers S, A, B, C y D. El archivo se actualiza solo y puedes deshacer.
- **Ver la matriz impacto × esfuerzo**: victorias rápidas, apuestas grandes, relleno y pozos de tiempo.
- **Recibir avisos** cuando algo parece mal ubicado, por ejemplo una victoria rápida olvidada en el tier D.
- **Ver dependencias**: qué mejora está esperando a cuál.
- **Marcar el progreso** con un clic: Pendiente → En curso → Hecho. Con Alt+clic, Descartado.
- **Comparar versiones** para ver qué subió, qué bajó, qué es nuevo y qué se terminó.
- **Exportar el tablero como PNG** y compartirlo.

<p align="center">
  <img src="docs/detalle.jpg" width="820" alt="Detalle de una mejora"><br>
  <sub>Haz clic en una card para ver qué es, por qué está ahí y qué desbloquea</sub>
</p>

<p align="center">
  <img src="docs/comparar.jpg" width="820" alt="Comparación entre versiones"><br>
  <sub>Compara contra una versión anterior</sub>
</p>

---

## Dos estilos

En los ajustes de VS Code busca **TierLens**:

| Ajuste | Opciones |
|---|---|
| `tierlens.theme` | `arcade`: pantalla de selección de luchador · `botin`: cómic con colores de rareza |
| `tierlens.texture` | `brillo` · `puntos` · `foco` · `cuadricula` · `franjas` (solo en arcade) |

<p align="center">
  <img src="docs/tablero-arcade.jpg" width="820" alt="Tema arcade"><br>
  <sub>Tema arcade</sub>
</p>

---

## Cómo es el archivo

Un `.tierlist.json` con tus mejoras. El editor te ayuda con autocompletado mientras escribes.

```json
{
  "title": "Mejoras de mi app",
  "app": "Mi App",
  "items": [
    {
      "id": "M-01",
      "title": "Backup automático",
      "tier": "S",
      "description": "Guardar una copia de la base al cerrar.",
      "why": "Si el disco falla, hoy se pierde todo.",
      "impact": 5,
      "effort": 2,
      "risk": 1,
      "status": "todo"
    }
  ]
}
```

| Campo | Qué significa |
|---|---|
| `tier` | **S** hazlo ya · **A** alto valor · **B** vale la pena · **C** si sobra tiempo · **D** congelado |
| `impact` `effort` `risk` | Del 1 al 5 |
| `status` | `todo` · `doing` · `done` · `dropped` |
| `dependsOn` | Opcional: ids de las mejoras de las que depende |
| `tags` | Opcional: etiquetas libres |

---

## Comandos

| Comando | Para qué |
|---|---|
| **TierLens: Abrir tierlist** | Abre el tablero del archivo actual |
| **TierLens: Nueva tierlist** | Crea un archivo nuevo en tu proyecto |
| **TierLens: Copiar prompt para pedir una tierlist** | Copia un pedido listo para tu asistente de IA |
| **TierLens: Comparar con otra versión** | Muestra los cambios frente a otra tierlist |
| **TierLens: Exportar tablero como PNG** | Guarda una imagen del tablero |

---

<p align="center">
  ¿Encontraste un error o tienes una idea? <a href="https://github.com/miguelacaceresrios/TierLens/issues">Cuéntamelo en GitHub</a>.<br><br>
  <sub>MIT · Isometrical · html-to-image (MIT) · Bangers (SIL OFL 1.1)</sub>
</p>
