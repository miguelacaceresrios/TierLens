<div align="center">

<table>
<tr>
<td align="center" width="900">

<br>

<img src="docs/icon.png" width="96" alt="TierLens">

<h1>TierLens</h1>

Tierlists de mejoras para VS Code.<br>
Abre cualquier <code>.tierlist.json</code> como un tablero S–D y decide qué hacer primero.

<br><br>

</td>
</tr>
</table>

<br>

<img src="docs/tablero-botin.jpg" width="900" alt="Tablero en el tema botín">

</div>

<br>

---

<br>

<div align="center">

<table>
<tr>
<td width="900">

<h1 align="center">Qué hace</h1>

<br>

Cada vez que una app mejora, aparece la misma pregunta: de todo lo que se podría hacer, qué conviene primero. TierLens toma una lista de mejoras con impacto, esfuerzo y riesgo, y la muestra como un tablero donde esa respuesta se ve de un vistazo.

<br>

<table>
<tr><td><b>Tablero por tiers</b></td><td>Filas S, A, B, C y D con drag & drop. Mover una card reescribe el JSON y se puede deshacer.</td></tr>
<tr><td><b>Matriz impacto × esfuerzo</b></td><td>Victorias rápidas, apuestas grandes, relleno y pozos de tiempo, con cada mejora ubicada en su cuadrante.</td></tr>
<tr><td><b>Alertas de tier</b></td><td>Avisa cuando algo en S o A cae en pozo de tiempo, o cuando una victoria rápida quedó en C o D.</td></tr>
<tr><td><b>Dependencias</b></td><td>Una mejora que depende de otra sin terminar muestra a quién está esperando.</td></tr>
<tr><td><b>Estados</b></td><td>Clic en el estado de una card: Pendiente, En curso, Hecho. Alt+clic: Descartado.</td></tr>
<tr><td><b>Detalle</b></td><td>Clic en una card abre qué es, por qué está en ese tier, de qué depende y qué desbloquea.</td></tr>
<tr><td><b>Comparar versiones</b></td><td>Contra una tierlist anterior: qué subió, qué bajó, qué es nuevo, qué se completó y qué se eliminó.</td></tr>
<tr><td><b>Exportar PNG</b></td><td>Guarda el tablero completo con el tema activo, listo para compartir.</td></tr>
</table>

<br>

</td>
</tr>
</table>

</div>

<br>

---

<br>

<div align="center">

<table>
<tr>
<td align="center" width="900">

<h1>Capturas</h1>

<br>

<img src="docs/detalle.jpg" width="820" alt="Panel de detalle">

<br><br>
<sub>Panel de detalle de una mejora</sub>
<br><br>

<img src="docs/comparar.jpg" width="820" alt="Comparación entre versiones">

<br><br>
<sub>Comparación contra la versión anterior</sub>
<br><br>

<img src="docs/tablero-arcade.jpg" width="820" alt="Tema arcade">

<br><br>
<sub>Tema arcade</sub>
<br><br>

</td>
</tr>
</table>

</div>

<br>

---

<br>

<div align="center">

<table>
<tr>
<td width="900">

<h1 align="center">Formato</h1>

<br>

Un archivo <code>&lt;app&gt;.tierlist.json</code>. El schema incluido da autocompletado y validación en el editor.

```json
{
  "title": "Mejoras Atta v0.4",
  "app": "Atta POS",
  "date": "2026-12-02",
  "items": [
    {
      "id": "ATT-01",
      "title": "Backup automático de la base",
      "tier": "S",
      "description": "Copia en caliente con VACUUM INTO al cerrar caja.",
      "why": "Un disco dañado hoy borra inventario y ventas sin vuelta atrás.",
      "impact": 5,
      "effort": 2,
      "risk": 1,
      "tags": ["datos"],
      "dependsOn": [],
      "status": "doing"
    }
  ]
}
```

<br>

<table>
<tr><td><code>tier</code></td><td>S hazlo ya · A alto valor · B vale la pena · C si sobra tiempo · D congelado</td></tr>
<tr><td><code>impact</code> <code>effort</code> <code>risk</code></td><td>1 a 5</td></tr>
<tr><td><code>status</code></td><td><code>todo</code> · <code>doing</code> · <code>done</code> · <code>dropped</code></td></tr>
<tr><td><code>tiers</code></td><td>Opcional, para nombres y colores propios por tier</td></tr>
</table>

<br>

El comando <b>TierLens: Copiar prompt para pedir una tierlist</b> deja en el portapapeles el pedido con este formato, listo para pegarlo en un asistente.

<br>

</td>
</tr>
</table>

</div>

<br>

---

<br>

<div align="center">

<table>
<tr>
<td width="900">

<h1 align="center">Uso</h1>

<br>

<table>
<tr><td><b>TierLens: Abrir tierlist</b></td><td>También desde el ícono del editor o clic derecho sobre un <code>.tierlist.json</code></td></tr>
<tr><td><b>TierLens: Nueva tierlist</b></td><td>Crea <code>&lt;app&gt;.tierlist.json</code> en la raíz del workspace</td></tr>
<tr><td><b>TierLens: Comparar con otra versión</b></td><td>Elige la tierlist anterior</td></tr>
<tr><td><b>TierLens: Exportar tablero como PNG</b></td><td>Guarda la captura donde elijas</td></tr>
<tr><td><b>TierLens: Copiar prompt para pedir una tierlist</b></td><td>Pedido con el formato exacto</td></tr>
</table>

<br>

<table>
<tr><td><code>tierlens.theme</code></td><td><code>arcade</code> — pantalla de selección de luchador<br><code>botin</code> — cómic cel-shaded con colores de rareza</td></tr>
<tr><td><code>tierlens.texture</code></td><td><code>brillo</code> · <code>puntos</code> · <code>foco</code> · <code>cuadricula</code> · <code>franjas</code> (tema arcade)</td></tr>
</table>

<br>

</td>
</tr>
</table>

</div>

<br>

---

<br>

<div align="center">

<table>
<tr>
<td width="900">

<h1 align="center">Desarrollo</h1>

<br>

```bash
npm install
npm run compile      # o F5 para abrir el Extension Host con /examples
npm run package      # genera la .vsix
```

<br>

<table>
<tr><td><code>src/</code></td><td>Extensión: comandos, panel, lectura y escritura del JSON</td></tr>
<tr><td><code>media/</code></td><td>Webview: render, estilos, fuente e ícono</td></tr>
<tr><td><code>examples/</code></td><td>Tierlists de ejemplo</td></tr>
<tr><td><code>docs/</code></td><td>Capturas del README</td></tr>
</table>

<br>

</td>
</tr>
</table>

</div>

<br>

---

<br>

<div align="center">

<table>
<tr>
<td align="center" width="900">

<br>

MIT · Isometrical

<br><br>

<sub>html-to-image (MIT) · Bangers (SIL OFL 1.1)</sub>

<br><br>

</td>
</tr>
</table>

</div>
