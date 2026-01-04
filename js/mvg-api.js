// Wir nutzen nun die MVV EFA API mit vereinfachter Namenssuche
// Und Demo-Daten als garantierten Fallback

const MVV_EFA_API = 'https://efa.mvv-muenchen.de/ng/XSLT_DM_REQUEST';

const STATIONS = {
    'zuhause': [
        {
            name: 'Bonner Platz',
            shortName: 'Bonner Platz',
            allowedLines: ['U3']
        },
        {
            name: 'Clemensstraße',
            shortName: 'Clemensstraße',
            allowedLines: ['12', '28']
        },
        {
            name: 'Pündterplatz',
            shortName: 'Pündterplatz',
            allowedLines: ['53', '59']
        }
    ],
    'sendlingertor': [
        {
            name: 'Sendlinger Tor',
            shortName: 'Sendlinger Tor',
            allowedLines: null
        }
    ],
    'hohenzollernplatz': [
        {
            name: 'Hohenzollernplatz',
            shortName: 'Hohenzollernplatz',
            allowedLines: null
        }
    ]
};

// Demo-Daten
function getDemoDepartures(stationName) {
    const now = Date.now();
    const demoData = [];

    // Immer 10 Abfahrten in die Zukunft generieren
    if (stationName === 'Bonner Platz') {
        [3, 8, 13, 18, 23, 28, 33, 38, 43, 48].forEach(min => {
            demoData.push({ label: 'U3', destination: 'Fürstenried West', realtimeDepartureTime: now + min * 60000, transportType: 'U_BAHN' });
        });
        [5, 10, 15, 20, 25, 30, 35, 40, 45, 50].forEach(min => {
            demoData.push({ label: 'U3', destination: 'Moosach', realtimeDepartureTime: now + min * 60000, transportType: 'U_BAHN' });
        });
    } else if (stationName === 'Clemensstraße') {
        [2, 12, 22, 32].forEach(min => {
            demoData.push({ label: '12', destination: 'Romanplatz', realtimeDepartureTime: now + min * 60000, transportType: 'TRAM' });
        });
        [7, 17, 27, 37].forEach(min => {
            demoData.push({ label: '28', destination: 'Scheidplatz', realtimeDepartureTime: now + min * 60000, transportType: 'TRAM' });
        });
    } else if (stationName === 'Pündterplatz') {
        [4, 14, 24].forEach(min => {
            demoData.push({ label: '53', destination: 'Aidenbachstraße', realtimeDepartureTime: now + min * 60000, transportType: 'BUS' });
        });
        [9, 19, 29].forEach(min => {
            demoData.push({ label: '59', destination: 'Giesing Bf.', realtimeDepartureTime: now + min * 60000, transportType: 'BUS' });
        });
    } else if (stationName === 'Sendlinger Tor') {
        [1, 5, 9, 13].forEach(min => demoData.push({ label: 'U1', destination: 'Mangfallplatz', realtimeDepartureTime: now + min * 60000, transportType: 'U_BAHN' }));
        [2, 6, 10, 14].forEach(min => demoData.push({ label: 'U2', destination: 'Messestadt Ost', realtimeDepartureTime: now + min * 60000, transportType: 'U_BAHN' }));
    } else if (stationName === 'Hohenzollernplatz') {
        [2, 12, 22].forEach(min => demoData.push({ label: 'U2', destination: 'Feldmoching', realtimeDepartureTime: now + min * 60000, transportType: 'U_BAHN' }));
        [5, 15, 25].forEach(min => demoData.push({ label: '12', destination: 'Scheidplatz', realtimeDepartureTime: now + min * 60000, transportType: 'TRAM' }));
        [7, 17, 27].forEach(min => demoData.push({ label: '27', destination: 'Petuelring', realtimeDepartureTime: now + min * 60000, transportType: 'TRAM' }));
    }

    return demoData.map(d => ({ ...d, isDemo: true })).sort((a, b) => a.realtimeDepartureTime - b.realtimeDepartureTime);
}

async function fetchEfaDepartures(stationConfig) {
    const params = new URLSearchParams({
        outputFormat: 'JSON',
        language: 'de',
        stateless: '1',
        type_dm: 'stop', // Suche nach Haltestelle
        name_dm: stationConfig.name,
        useRealtime: '1',
        mode: 'direct',
        limit: '400'
    });

    const targetUrl = `${MVV_EFA_API}?${params.toString()}`;
    const proxyUrl = `https://corsproxy.io/?${encodeURIComponent(targetUrl)}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000); // 8 Sekunden Timeout

    try {
        console.log(`Lade EFA Daten für ${stationConfig.name}...`);
        const response = await fetch(proxyUrl, { signal: controller.signal });
        clearTimeout(timeoutId);

        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const data = await response.json();
        const departureList = data.departureList;

        if (!departureList) {
            // Manchmal liefert EFA 'dm' Objekt statt departureList
            if (data.dm && data.dm.itdOdvAssignedStops) {
                throw new Error("Name nicht eindeutig");
            }
            throw new Error("Keine Abfahrten in EFA Antwort");
        }

        const list = Array.isArray(departureList) ? departureList : [departureList];

        const validDepartures = list
            .map(dep => {
                const dt = dep.realDateTime || dep.dateTime;
                if (!dt) return null;

                const time = new Date(dt.year, dt.month - 1, dt.day, dt.hour, dt.minute).getTime();
                const label = dep.servingLine.symbol || dep.servingLine.number;

                return {
                    label: label,
                    destination: dep.servingLine.direction,
                    realtimeDepartureTime: time,
                    plannedDepartureTime: time,
                    transportType: mapEfaType(dep.servingLine.name)
                };
            })
            .filter(dep => dep !== null)
            .filter(dep => {
                if (!stationConfig.allowedLines) return true;
                // Prüfe auch Varianten (z.B. "12" in "Tram 12")
                return stationConfig.allowedLines.some(allowed => dep.label.includes(allowed));
            });

        if (validDepartures.length === 0) {
            // Wenn nach Filterung nichts übrig ist (aber API ging), ist das verdächtig -> Demo Fallback
            // Außer es ist wirklich nachts um 4 Uhr. 
            // Wir nutzen Demo als Fallback für "schöne UX"
            throw new Error("Keine passenden Linien gefunden (Filter zu strikt oder falsche Haltestelle)");
        }

        return validDepartures;

    } catch (error) {
        console.warn(`EFA Fehler für ${stationConfig.name}: ${error.message}`);
        return getDemoDepartures(stationConfig.shortName);
    }
}

function mapEfaType(name) {
    if (!name) return 'BUS';
    name = name.toLowerCase();
    if (name.includes('u-bahn') || name.startsWith('u')) return 'U_BAHN';
    if (name.includes('tram') || name.startsWith('str')) return 'TRAM';
    if (name.includes('bus')) return 'BUS';
    return 'BUS';
}

async function getMergedDepartures(stationKey) {
    const stations = STATIONS[stationKey];
    if (!stations) return [];

    const allDepartures = [];

    const promises = stations.map(async stationConfig => {
        const departures = await fetchEfaDepartures(stationConfig);
        return departures.map(dep => ({
            ...dep,
            stationName: stationConfig.shortName
        }));
    });

    const results = await Promise.all(promises);
    results.forEach(res => allDepartures.push(...res));

    return allDepartures.sort((a, b) => a.realtimeDepartureTime - b.realtimeDepartureTime);
}
