document.addEventListener('DOMContentLoaded', () => {
    const stationSelect = document.getElementById('stationSelect');
    const destinationSelect = document.getElementById('destinationSelect');
    const swapBtn = document.getElementById('swapBtn');
    const departuresContainer = document.getElementById('departuresContainer');
    const refreshBtn = document.getElementById('refreshBtn');

    stationSelect.addEventListener('change', loadDepartures);
    destinationSelect.addEventListener('change', loadDepartures);
    refreshBtn.addEventListener('click', loadDepartures);

    swapBtn.addEventListener('click', () => {
        const temp = stationSelect.value;
        stationSelect.value = destinationSelect.value;
        destinationSelect.value = temp;
        loadDepartures();
    });

    async function loadDepartures() {
        const stationKey = stationSelect.value;
        if (!stationKey) return;

        // Zeige Ladezustand
        departuresContainer.innerHTML = `
            <div class="card">
                <div class="empty-state">Lade Abfahrten...</div>
            </div>
        `;

        const departures = await getMergedDepartures(stationKey);
        renderDepartures(departures);
    }

    function renderDepartures(departures) {
        if (departures.length === 0) {
            departuresContainer.innerHTML = `
                <div class="card">
                    <div class="empty-state">Keine Abfahrten gefunden oder Fehler beim Laden.</div>
                </div>
            `;
            return;
        }

        // Prüfe auf Demo-Daten
        const isDemo = departures.some(d => d.isDemo);
        if (isDemo) {
            const demoNotice = document.createElement('div');
            demoNotice.className = 'active-trip';
            demoNotice.style.marginBottom = '10px';
            demoNotice.innerHTML = '<strong>Hinweis:</strong> Live-Daten nicht verfügbar. Zeige Demo-Daten.';
            // Entferne alte Notice falls vorhanden
            const oldNotice = departuresContainer.querySelector('.active-trip');
            if (oldNotice) oldNotice.remove();
            departuresContainer.prepend(demoNotice);
        }

        // Gruppiere nach Haltestelle für bessere Übersicht (optional, aber User wollte spezifisches Schema)
        // Aber er sagte auch "Sortiert nach Zeit" macht Sinn.
        // Die Anforderung war:
        // "Bonner Platz U3 > Fürstenried West in 3 Minuten, Moosach in 5 Minuten, 
        // Tram Clemensstraße 12 und 28 gleiches Schema, 
        // Bus Pündterplatz 53 und 59."

        // Ich gruppiere nach Haltestelle + Transportmittel
        const groups = {};
        departures.forEach(dep => {
            const key = `${dep.stationName} ${dep.label}`;
            if (!groups[key]) groups[key] = {
                stationName: dep.stationName,
                line: dep.label,
                transportType: dep.transportType,
                departures: []
            };
            groups[key].departures.push(dep);
        });

        let html = '';
        const now = Date.now();

        // Filtere Abfahrten in der Vergangenheit (Toleranz 15 Sekunden)
        const activeDepartures = departures.filter(dep => {
            const time = dep.realtimeDepartureTime || dep.plannedDepartureTime;
            return (time - now) > -15000;
        });

        // Wir gehen die Stationen in der Reihenfolge von STATIONS['zuhause'] durch, wenn es 'zuhause' ist
        const stationOrder = STATIONS[stationSelect.value].map(s => s.name);

        stationOrder.forEach(stationName => {
            const stationDepartures = activeDepartures.filter(d => d.stationName === stationName);
            if (stationDepartures.length > 0) {
                html += `<div class="station-header">${stationName}</div>`;
                html += `<div class="card">`;

                // Gruppiere nach Linie UND Ziel innerhalb der Station
                const groups = {};
                stationDepartures.forEach(dep => {
                    const groupKey = `${dep.label}-${dep.destination}`;
                    if (!groups[groupKey]) groups[groupKey] = [];
                    groups[groupKey].push(dep);
                });

                const groupKeys = Object.keys(groups);
                groupKeys.forEach((groupKey, groupIndex) => {
                    const lineDeps = groups[groupKey].slice(0, 2); // Max 2 Abfahrten pro Richtung
                    const tType = lineDeps[0].transportType.toLowerCase();
                    // Mapping für verschiedene API Typen
                    let badgeClass = 'line-bus';
                    if (tType.includes('subway') || tType.includes('u-bahn') || tType.includes('u_bahn')) badgeClass = 'line-u3';
                    else if (tType.includes('tram')) badgeClass = 'line-tram';

                    lineDeps.forEach((dep, index) => {
                        const diffMs = dep.realtimeDepartureTime - now;
                        const diffMins = Math.max(0, Math.floor(diffMs / 60000));
                        const isUrgent = diffMins <= 1;

                        html += `
                            <div class="departure-item">
                                <div class="line-badge ${badgeClass}">${dep.label}</div>
                                <div class="departure-info ${isUrgent ? 'blink' : ''}">
                                    <strong>${dep.destination}</strong>
                                </div>
                                <div class="departure-time ${isUrgent ? 'blink' : ''}">${diffMins} Min</div>
                            </div>
                        `;
                    });

                    // Divider einfügen zwischen den verschiedenen Richtungen/Linien
                    if (groupIndex < groupKeys.length - 1) {
                        html += `<div class="departure-divider"></div>`;
                    }
                });

                html += `</div>`;
            }
        });

        departuresContainer.innerHTML = html;
    }

    // Initial laden
    loadDepartures();

    // Auto-Refresh alle 15 Sekunden
    setInterval(loadDepartures, 15000);
});
