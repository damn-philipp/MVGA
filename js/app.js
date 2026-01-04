document.addEventListener('DOMContentLoaded', () => {
    const stationSelect = document.getElementById('stationSelect');
    const destinationSelect = document.getElementById('destinationSelect');
    const swapBtn = document.getElementById('swapBtn');
    const departuresContainer = document.getElementById('departuresContainer');
    const refreshBtn = document.getElementById('refreshBtn');
    const settingsButton = document.getElementById('settingsButton');
    const backButton = document.getElementById('backButton');
    const closeSettingsBtn = document.getElementById('closeSettingsBtn');
    const mainContent = document.getElementById('mainContent');
    const settingsContent = document.getElementById('settingsContent');
    const themeSelect = document.getElementById('themeSelect');
    const dynamicClockToggle = document.getElementById('dynamicClockToggle');
    const modeToggle = document.getElementById('modeToggle');
    const departuresModeBtn = document.getElementById('departuresModeBtn');
    const connectionModeBtn = document.getElementById('connectionModeBtn');
    const stationLabel = document.getElementById('stationLabel');
    const destinationGroup = document.getElementById('destinationGroup');

    let currentMode = 'departures'; // 'departures' or 'connection'
    let currentRequestId = 0;

    // --- CONNECTION RULES ---
    // Definiert erlaubte Verbindungen (Whitelist).
    // Nur Linien, die hier gelistet sind, werden im Verbindungs-Modus angezeigt.
    // So fügen Sie neue Verbindungen hinzu:
    // 1. Key: 'start-ziel' (muss mit value im HTML select übereinstimmen)
    // 2. Array von Objekten: { station: 'Haltestellen Name (shortName)', lines: ['Linien'], destinations: ['Ziel Text'] }
    const ROUTING_RULES = {
        'zuhause-sendlingertor': [
            // Von Bonner Platz (U3) Richtung Süden
            { station: 'Bonner Platz', lines: ['U3'], destinations: ['Fürstenried', 'Sendlinger Tor', 'Thalkirchen', 'Obersendling', 'Brudermühlstraße'] },
            // Von Clemensstraße (Tram 28) Richtung Zentrum
            { station: 'Clemensstraße', lines: ['28'], destinations: ['Sendlinger Tor'] }
        ],
        'sendlingertor-zuhause': [
            // Vom Sendlinger Tor (U3) Richtung Norden (Bonner Platz)
            { station: 'Sendlinger Tor', lines: ['U3'], destinations: ['Moosach', 'Olympiazentrum', 'Münchner Freiheit'] },
            // Vom Sendlinger Tor (Tram 28) Richtung Norden (Clemensstraße)
            { station: 'Sendlinger Tor', lines: ['28'], destinations: ['Scheidplatz'] }
        ],
        // --- HOHENZOLLERNPLATZ REGELN ---
        'zuhause-hohenzollernplatz': [
            { station: 'Clemensstraße', lines: ['12', '28'], destinations: ['Romanplatz', 'Sendlinger Tor'] }
            // Pündterplatz One-Way: Keine Verbindung von Pündterplatz zum Hohenzollernplatz
        ],
        'hohenzollernplatz-zuhause': [
            { station: 'Hohenzollernplatz', lines: ['12', '28'], destinations: ['Scheidplatz', 'Schwabing'] }, // Tram 12/28 Richtung Norden
            { station: 'Hohenzollernplatz', lines: ['53', '59'], destinations: ['Münchner Freiheit', 'Giesing'] } // Bus 53/59 Richtung Osten
        ],
        'sendlingertor-hohenzollernplatz': [
            { station: 'Sendlinger Tor', lines: ['U2', 'U8'], destinations: ['Feldmoching', 'Harthof'] },
            { station: 'Sendlinger Tor', lines: ['27', '28'], destinations: ['Petuelring', 'Scheidplatz'] }
        ],
        'hohenzollernplatz-sendlingertor': [
            { station: 'Hohenzollernplatz', lines: ['U2', 'U8'], destinations: ['Messestadt', 'Neuperlach'] },
            { station: 'Hohenzollernplatz', lines: ['27', '28'], destinations: ['Sendlinger Tor'] }
        ]
    };

    // --- NAVIGATION ---
    settingsButton.addEventListener('click', () => {
        mainContent.classList.add('hidden');
        settingsContent.classList.remove('hidden');
        settingsButton.classList.add('hidden');
        refreshBtn.classList.add('hidden');
        backButton.classList.remove('hidden');
    });

    function goBack() {
        settingsContent.classList.add('hidden');
        mainContent.classList.remove('hidden');
        settingsButton.classList.remove('hidden');
        refreshBtn.classList.remove('hidden');
        backButton.classList.add('hidden');
    }

    closeSettingsBtn.addEventListener('click', goBack);
    backButton.addEventListener('click', goBack);

    // --- MODE TOGGLE ---
    departuresModeBtn.addEventListener('click', () => {
        setMode('departures');
    });

    connectionModeBtn.addEventListener('click', () => {
        setMode('connection');
    });

    function toggleElement(el, show) {
        if (show) {
            el.classList.remove('hidden');
            // Force reflow
            void el.offsetWidth;
            el.classList.remove('animated-hidden');
        } else {
            el.classList.add('animated-hidden');
            setTimeout(() => {
                if (el.classList.contains('animated-hidden')) {
                    el.classList.add('hidden');
                }
            }, 250);
        }
    }

    function setMode(mode) {
        currentMode = mode;
        const isDepartures = mode === 'departures';

        if (isDepartures) {
            departuresModeBtn.classList.add('active');
            connectionModeBtn.classList.remove('active');
            stationLabel.textContent = 'Haltestelle';
        } else {
            departuresModeBtn.classList.remove('active');
            connectionModeBtn.classList.add('active');
            stationLabel.textContent = 'Von';
        }

        toggleElement(destinationGroup, !isDepartures);
        toggleElement(swapBtn, !isDepartures);

        loadDepartures(false);
    }

    // --- THEME LOGIC ---
    function applyTheme(theme) {
        if (theme === 'system') {
            document.documentElement.removeAttribute('data-theme');
        } else {
            document.documentElement.setAttribute('data-theme', theme);
        }
        localStorage.setItem('theme', theme);
    }

    themeSelect.addEventListener('change', (e) => {
        applyTheme(e.target.value);
    });

    // Load saved theme
    const savedTheme = localStorage.getItem('theme') || 'system';
    themeSelect.value = savedTheme;
    applyTheme(savedTheme);

    // --- DYNAMIC CLOCK SETTING ---
    dynamicClockToggle.addEventListener('change', (e) => {
        localStorage.setItem('dynamicClock', e.target.checked);
        loadDepartures(false);
    });

    const savedDynamicClock = localStorage.getItem('dynamicClock') === 'true';
    dynamicClockToggle.checked = savedDynamicClock;

    // --- DEPARTURES ---
    function updateStationIcons() {
        // Update Station Select (Links/Oben)
        const stationGroup = stationSelect.closest('.input-group');
        if (stationSelect.value === 'zuhause') {
            stationGroup.classList.add('icon-zuhause');
        } else {
            stationGroup.classList.remove('icon-zuhause');
        }

        // Update Destination Select (Rechts/Unten)
        const destGroup = destinationSelect.closest('.input-group');
        if (destinationSelect.value === 'zuhause') {
            destGroup.classList.add('icon-zuhause');
        } else {
            destGroup.classList.remove('icon-zuhause');
        }
    }

    function handleStationChange(isDestinationChange) {
        // Verhindere Auswahl von Start == Ziel
        if (currentMode === 'connection' && stationSelect.value === destinationSelect.value) {
            // Wähle intelligent eine andere Station
            let otherVal = 'zuhause';
            if (stationSelect.value === 'zuhause') otherVal = 'sendlingertor';
            else if (stationSelect.value === 'sendlingertor') otherVal = 'hohenzollernplatz';

            if (isDestinationChange) {
                stationSelect.value = otherVal;
            } else {
                destinationSelect.value = otherVal;
            }
        }

        updateStationIcons();
        loadDepartures(false);
    }

    // Initial Icon State
    updateStationIcons();

    stationSelect.addEventListener('change', () => handleStationChange(false));
    destinationSelect.addEventListener('change', () => handleStationChange(true));
    refreshBtn.addEventListener('click', () => loadDepartures(false));

    swapBtn.addEventListener('click', () => {
        const temp = stationSelect.value;
        stationSelect.value = destinationSelect.value;
        destinationSelect.value = temp;
        updateStationIcons();
        loadDepartures(false);
    });

    async function loadDepartures(isAutoRefresh = false) {
        const stationKey = stationSelect.value;
        if (!stationKey) return;

        const requestId = ++currentRequestId;

        // Zeige Ladezustand & Animation nur beim manuellen Laden oder Wechsel
        if (!isAutoRefresh) {
            // Fade Out old content
            departuresContainer.style.opacity = '0';
            await new Promise(resolve => setTimeout(resolve, 200));

            // Check ob inzwischen ein neuer Request gestartet wurde
            if (requestId !== currentRequestId) return;

            departuresContainer.innerHTML = `
                <div class="card">
                    <div class="spinner-container">
                        <div class="ios-spinner">
                            <div class="blade"></div><div class="blade"></div><div class="blade"></div><div class="blade"></div>
                            <div class="blade"></div><div class="blade"></div><div class="blade"></div><div class="blade"></div>
                            <div class="blade"></div><div class="blade"></div><div class="blade"></div><div class="blade"></div>
                        </div>
                        <div class="spinner-text">Lade Abfahrten...</div>
                    </div>
                </div>
            `;
            // Fade In Loading Message
            departuresContainer.style.opacity = '1';
        }

        try {
            const departures = await getMergedDepartures(stationKey);

            // Wenn inzwischen ein neuer Request gestartet wurde, diesen hier abbrechen
            if (requestId !== currentRequestId) return;

            if (!isAutoRefresh) {
                // Fade Out Loading Message
                departuresContainer.style.opacity = '0';
                await new Promise(resolve => setTimeout(resolve, 200));
            }

            renderDepartures(departures);

            if (!isAutoRefresh) {
                // Fade In New Content
                requestAnimationFrame(() => {
                    departuresContainer.style.opacity = '1';
                });
            }
        } catch (error) {
            console.error("Fehler beim Laden:", error);
            if (requestId !== currentRequestId) return;

            departuresContainer.innerHTML = `
                <div class="card">
                    <div class="empty-state">Fehler beim Laden der Daten.</div>
                </div>
            `;
            departuresContainer.style.opacity = '1';
        }
    }

    function normalizeDestination(dest) {
        if (!dest) return "";
        return dest
            .replace(/Bahnhof/g, 'Bf.')
            .replace(/Hauptbahnhof/g, 'Hbf.')
            .replace(/St\./g, 'Sankt')
            .trim();
    }

    function getDirectionKey(line, destination) {
        const dest = destination.toLowerCase();
        const lineNum = line.replace(/\D/g, '');

        // U-Bahn Richtungen
        if (line.includes('U')) {
            // Nord/West Richtungen (U1 OEZ, U2 Feldmoching, U3 Moosach, U6 Garching)
            if (dest.includes('moosach') || dest.includes('garching') || dest.includes('fröttmaning') ||
                dest.includes('kieferngarten') || dest.includes('oez') || dest.includes('einkaufszentrum') ||
                dest.includes('feldmoching') || dest.includes('westfriedhof') || dest.includes('olympia') ||
                dest.includes('nord')) return 'NW';

            // Süd/Ost Richtungen (U1 Mangfallplatz, U2 Messestadt, U3 Fürstenried, U6 Großhadern)
            if (dest.includes('fürstenried') || dest.includes('großhadern') || dest.includes('klinikum') ||
                dest.includes('messestadt') || dest.includes('mangfallplatz') || dest.includes('harras') ||
                dest.includes('neuperlach') || dest.includes('süd')) return 'SO';

            // Sonderfall Innenstadt (wenn man von außen kommt)
            if (dest.includes('hauptbahnhof') || dest.includes('sendlinger') || dest.includes('marienplatz') ||
                dest.includes('freiheit')) return 'City';
        }

        // Tram & Bus (Hier gruppieren wir meist nach den Endhaltestellen)
        // Wir nehmen einfach das normalisierte Ziel als Key, es sei denn wir kennen die Linie
        if (lineNum === '28') {
            if (dest.includes('scheidplatz')) return 'N';
            if (dest.includes('sendlinger')) return 'S';
        }
        if (lineNum === '12') {
            if (dest.includes('scheidplatz')) return 'N';
            if (dest.includes('romanplatz')) return 'S';
        }
        if (lineNum === '53') {
            if (dest.includes('freiheit')) return 'N';
            if (dest.includes('aidenbach')) return 'S';
        }
        if (lineNum === '59') {
            if (dest.includes('freiheit')) return 'N';
            if (dest.includes('giesing')) return 'S';
        }

        return normalizeDestination(destination);
    }

    function renderDepartures(departures) {
        // Filterung nach Verbindung falls gewünscht
        if (currentMode === 'connection') {
            const destinationKey = destinationSelect.value;
            departures = filterByConnection(departures, stationSelect.value, destinationKey);
        }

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

        // Filtere Abfahrten in der Vergangenheit (Toleranz 15 Sek) und zu ferner Zukunft (> 60 Min)
        const activeDepartures = departures.filter(dep => {
            const time = dep.realtimeDepartureTime || dep.plannedDepartureTime;
            const diff = time - now;
            return diff > -15000 && diff < (60 * 60 * 1000);
        });

        // Wir gehen die Stationen in der Reihenfolge von STATIONS['zuhause'] durch, wenn es 'zuhause' ist
        const stationOrder = STATIONS[stationSelect.value].map(s => s.name);

        stationOrder.forEach(stationName => {
            const stationDepartures = activeDepartures.filter(d => d.stationName === stationName);
            if (stationDepartures.length > 0) {
                html += `<div class="station-header">${stationName}</div>`;

                // Gruppiere nach Linie UND Fahrtrichtung innerhalb der Station
                const groups = {};
                stationDepartures.forEach(dep => {
                    const dirKey = getDirectionKey(dep.label, dep.destination);
                    const groupKey = `${dep.label}-${dirKey}`;
                    if (!groups[groupKey]) groups[groupKey] = [];
                    // Wir speichern das normalisierte Ziel für die Anzeige
                    dep.displayDestination = normalizeDestination(dep.destination);
                    groups[groupKey].push(dep);
                });

                const groupKeys = Object.keys(groups).sort((a, b) => {
                    const lineA = groups[a][0].label;
                    const lineB = groups[b][0].label;

                    // Numerischer Vergleich für U-Bahnen und Liniennummern
                    const numA = parseInt(lineA.replace(/\D/g, '')) || 999;
                    const numB = parseInt(lineB.replace(/\D/g, '')) || 999;

                    if (numA !== numB) return numA - numB;
                    return lineA.localeCompare(lineB);
                });

                groupKeys.forEach((groupKey) => {
                    // Jede Verbindungsgruppe (z.B. U3 Richtung Moosach) bekommt eine eigene Karte
                    html += `<div class="card" style="padding: 18px; margin-bottom: 12px; border-radius: 16px;">`;
                    const lineDeps = groups[groupKey].slice(0, 2); // Max 2 Abfahrten pro Richtung
                    const tType = lineDeps[0].transportType.toLowerCase();

                    lineDeps.forEach((dep, index) => {
                        const diffMs = dep.realtimeDepartureTime - now;
                        const diffMins = Math.max(0, Math.floor(diffMs / 60000));
                        const isUrgent = diffMins === 1;
                        const isImmediate = diffMins === 0;

                        // Uhrzeit formatieren
                        const date = new Date(dep.realtimeDepartureTime);
                        const timeStr = date.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

                        let clockIcon;
                        if (dynamicClockToggle.checked) {
                            clockIcon = getClockIcon(date).replace('<svg ', '<svg opacity="0.6" ');
                        } else {
                            clockIcon = `<svg width="13" height="13" viewBox="0 0 20.2832 19.9316" xmlns="http://www.w3.org/2000/svg" style="margin-right: 3px; vertical-align: -2px;">
                                <path d="M9.96094 19.9219C15.459 19.9219 19.9219 15.459 19.9219 9.96094C19.9219 4.46289 15.459 0 9.96094 0C4.46289 0 0 4.46289 0 9.96094C0 15.459 4.46289 19.9219 9.96094 19.9219ZM9.96094 18.2617C5.37109 18.2617 1.66016 14.5508 1.66016 9.96094C1.66016 5.37109 5.37109 1.66016 9.96094 1.66016C14.5508 1.66016 18.2617 5.37109 18.2617 9.96094C18.2617 14.5508 14.5508 18.2617 9.96094 18.2617Z" fill="currentColor" opacity="0.6"/>
                                <path d="M4.85352 11.0156L9.95117 11.0156C10.332 11.0156 10.6348 10.7227 10.6348 10.332L10.6348 3.75C10.6348 3.36914 10.332 3.07617 9.95117 3.07617C9.57031 3.07617 9.27734 3.36914 9.27734 3.75L9.27734 9.6582L4.85352 9.6582C4.46289 9.6582 4.16992 9.95117 4.16992 10.332C4.16992 10.7227 4.46289 11.0156 4.85352 11.0156Z" fill="currentColor" opacity="0.6"/>
                            </svg>`;
                        }

                        // Badge Klasse bestimmen
                        let badgeClass = 'line-bus';
                        if (tType.includes('subway') || tType.includes('u-bahn') || tType.includes('u_bahn')) {
                            const lineNum = dep.label.replace(/\D/g, '');
                            badgeClass = lineNum ? `line-u${lineNum}` : 'line-u3';
                        } else if (tType.includes('tram')) {
                            badgeClass = 'line-tram';
                        }

                        html += `
                            <div class="departure-item" style="border-bottom: ${index === 0 && lineDeps.length > 1 ? '1px solid var(--card-border)' : 'none'}; padding: ${index === 0 && lineDeps.length > 1 ? '0 0 12px 0' : (index > 0 ? '12px 0 0 0' : '0')}">
                                <div class="line-badge ${badgeClass}">${dep.label}</div>
                                <div class="departure-info ${isImmediate ? 'blink-red' : (isUrgent ? 'blink' : '')}">
                                    <strong style="font-size: 16px;">${dep.displayDestination || dep.destination}</strong>
                                </div>
                                <div class="departure-time ${isImmediate ? 'blink-red' : (isUrgent ? 'blink' : '')}">
                                    <span class="departure-mins">${diffMins} Min</span>
                                    <div class="departure-clock">
                                        ${clockIcon}
                                        ${timeStr}
                                    </div>
                                </div>
                            </div>
                        `;
                    });
                    html += `</div>`;
                });
            }
        });

        departuresContainer.innerHTML = html;
    }

    // Initial laden
    loadDepartures(false);

    // --- CONNECTION FILTERING ---
    function filterByConnection(departures, fromKey, toKey) {
        const ruleKey = `${fromKey}-${toKey}`;
        const rules = ROUTING_RULES[ruleKey];

        // Wenn keine Regeln definiert sind, zeige alles
        if (!rules) return departures;

        return departures.filter(dep => {
            return rules.some(rule => {
                if (rule.station !== dep.stationName) return false;

                // Linie prüfen
                const lineMatch = rule.lines.some(l => dep.label.includes(l));
                if (!lineMatch) return false;

                // Ziel prüfen
                const destMatch = rule.destinations.some(d => dep.destination.includes(d));
                if (!destMatch) return false;

                return true;
            });
        });
    }

    // Auto-Refresh alle 15 Sekunden
    setInterval(() => loadDepartures(true), 15000);
});
