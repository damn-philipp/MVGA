/**
 * Generiert ein dynamisches SVG-Uhr-Icon im Stil von Apple.
 * @param {Date} date - Das Datum für die Uhrzeit.
 * @returns {string} Der SVG-String.
 */
function getClockIcon(date) {
    const hours = date.getHours();
    const minutes = date.getMinutes();

    // Berechne Winkel
    const hourRot = (hours % 12 + minutes / 60) * 30; // 30 Grad pro Stunde
    const minRot = minutes * 6; // 6 Grad pro Minute

    // Design-Parameter (basierend auf 20x20 ViewBox)
    const size = 20;
    const center = size / 2; // 10
    const strokeWidth = 1.5;

    // Radius des Rings
    const radius = 8.25;

    // Zeigerlängen
    // Etwas kürzer für mehr Abstand zum Rand
    const minLen = 5.0;
    const hourLen = 3.2;

    return `
    <svg width="14" height="14" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg" style="margin-right: 4px; vertical-align: -2px; display: inline-block;">
        <!-- Ring -->
        <circle cx="${center}" cy="${center}" r="${radius}" 
            stroke="currentColor" 
            stroke-width="${strokeWidth}" 
            fill="none" />
        
        <!-- Stundenzeiger -->
        <line x1="${center}" y1="${center}" x2="${center}" y2="${center - hourLen}" 
            stroke="currentColor" 
            stroke-width="${strokeWidth}" 
            stroke-linecap="round" 
            transform="rotate(${hourRot} ${center} ${center})" />
            
        <!-- Minutenzeiger -->
        <line x1="${center}" y1="${center}" x2="${center}" y2="${center - minLen}" 
            stroke="currentColor" 
            stroke-width="${strokeWidth}" 
            stroke-linecap="round" 
            transform="rotate(${minRot} ${center} ${center})" />
    </svg>
    `;
}
