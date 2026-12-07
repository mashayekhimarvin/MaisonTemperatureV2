// =====================================================
// CONFIGURATION SUPABASE
// =====================================================

const SUPABASE_URL =
    "https://gjkascxaefwcgkzjpavw.supabase.co";

const SUPABASE_KEY =
    "sb_publishable_BsqPKq2zm0mNWYFeEXnpbQ_kSAjBTPp";

const db = supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

// =====================================================
// AUTHENTIFICATION SUPABASE
// =====================================================

function afficherConnexion() {

    document.getElementById("loginPage").hidden = false;
    document.getElementById("dashboard").hidden = true;
}

function afficherDashboard() {

    document.getElementById("loginPage").hidden = true;
    document.getElementById("dashboard").hidden = false;
}

async function verifierSession() {

    const { data, error } = await db.auth.getUser();

    if (error || !data.user) {
        afficherConnexion();
        return;
    }

    afficherDashboard();
    await chargerDashboard();
}

async function connecterUtilisateur(email, password) {

    const { error } = await db.auth.signInWithPassword({
        email,
        password
    });

    if (error) {
        document.getElementById("loginError").textContent =
            "Adresse e-mail ou mot de passe incorrect.";
        return;
    }

    document.getElementById("loginError").textContent = "";

    afficherDashboard();
    await chargerDashboard();
}

// =====================================================
// VARIABLES
// =====================================================

const PIECES = [
    "SALON",
    "CHAMBRE",
    "EXTERIEUR"
];

const TIMEZONE = "Europe/Paris";

let temperatureChart = null;
let humidityChart = null;


// =====================================================
// GESTION DES DATES
// =====================================================

function dateLocaleISO(date = new Date()) {

    const parts = new Intl.DateTimeFormat(
        "en-CA",
        {
            timeZone: TIMEZONE,
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
        }
    ).formatToParts(date);

    const valeurs = Object.fromEntries(
        parts.map(p => [p.type, p.value])
    );

    return `${valeurs.year}-${valeurs.month}-${valeurs.day}`;
}


function ajouterJours(dateString, jours) {

    const date = new Date(dateString + "T12:00:00Z");

    date.setUTCDate(date.getUTCDate() + jours);

    return date.toISOString().slice(0, 10);
}


function heureParis(dateString) {

    return new Intl.DateTimeFormat(
        "fr-FR",
        {
            timeZone: TIMEZONE,
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23"
        }
    ).format(new Date(dateString));
}


// =====================================================
// CONVERSION JOURNEE FRANCAISE VERS UTC
// =====================================================

function debutJourUTC(dateString) {

    const [annee, mois, jour] =
        dateString.split("-").map(Number);

    const reference = Date.UTC(annee, mois - 1, jour);

    const formatteur = new Intl.DateTimeFormat(
        "en-GB",
        {
            timeZone: TIMEZONE,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hourCycle: "h23"
        }
    );

    let resultat = reference;

    for (let i = 0; i < 3; i++) {

        const parts = formatteur.formatToParts(
            new Date(resultat)
        );

        const p = Object.fromEntries(
            parts.map(x => [x.type, x.value])
        );

        const heureLocaleCommeUTC = Date.UTC(
            Number(p.year),
            Number(p.month) - 1,
            Number(p.day),
            Number(p.hour),
            Number(p.minute),
            Number(p.second)
        );

        resultat += reference - heureLocaleCommeUTC;
    }

    return new Date(resultat).toISOString();
}


// =====================================================
// RECUPERATION DES MESURES
// =====================================================

async function recupererMesures(dateSelectionnee) {

    const debut = debutJourUTC(dateSelectionnee);

    const fin = debutJourUTC(
        ajouterJours(dateSelectionnee, 1)
    );

    const mesures = [];

    const tailleLot = 1000;

    let debutLot = 0;

    while (true) {

        const { data, error } = await db
            .from("temperatures")
            .select(
                "id,piece,temperature,humidite,batterie,date_mesure"
            )
            .gte("date_mesure", debut)
            .lt("date_mesure", fin)
            .order("date_mesure", { ascending: true })
            .order("id", { ascending: true })
            .range(
                debutLot,
                debutLot + tailleLot - 1
            );

        if (error) {
            throw error;
        }

        mesures.push(...data);

        if (data.length < tailleLot) {
            break;
        }

        debutLot += tailleLot;
    }

    return mesures;
}


// =====================================================
// DERNIERE MESURE PAR PIECE
// =====================================================

function derniereMesureParPiece(mesures) {

    const resultat = {};

    for (const mesure of mesures) {
        resultat[mesure.piece] = mesure;
    }

    return resultat;
}


// =====================================================
// ANCIENNETE DES MESURES
// =====================================================

function derniereActivite(dateString) {

    const maintenant = new Date();

    const dateMesure = new Date(dateString);

    const minutes = Math.floor(
        (maintenant - dateMesure) / 60000
    );

    if (minutes <= 0) {
        return "à l'instant";
    }

    if (minutes === 1) {
        return "il y a 1 minute";
    }

    if (minutes < 60) {
        return `il y a ${minutes} minutes`;
    }

    const heures = Math.floor(minutes / 60);

    if (heures === 1) {
        return "il y a 1 heure";
    }

    return `il y a ${heures} heures`;
}


// =====================================================
// AFFICHAGE DES CARTES
// =====================================================

function afficherCartes(mesures) {

    const container =
        document.getElementById("sensorCards");

    container.innerHTML = "";

    const dernieres =
        derniereMesureParPiece(mesures);

    for (const piece of PIECES) {

        const mesure = dernieres[piece];

        if (!mesure) {
            continue;
        }

        const card = document.createElement("div");

        card.className = "sensor-card";

        const titre = document.createElement("h3");
        titre.textContent = piece;

        const temperature = document.createElement("p");
        temperature.textContent =
            `🌡️ ${mesure.temperature} °C`;

        const humidite = document.createElement("p");
        humidite.textContent =
            `💧 ${mesure.humidite} %`;

        const batterie = document.createElement("p");
        batterie.textContent =
            `🔋 ${mesure.batterie ?? "?"} %`;

        const derniereDate = document.createElement("small");
        derniereDate.textContent =
            derniereActivite(mesure.date_mesure);

        card.append(
            titre,
            temperature,
            humidite,
            batterie,
            derniereDate
        );

        container.appendChild(card);
    }

    if (container.children.length === 0) {
        container.textContent =
            "Aucune mesure pour cette journée.";
    }
}


// =====================================================
// CONSTRUCTION DES GRAPHIQUES
// =====================================================

function afficherGraphiques(mesures) {

    if (temperatureChart) {
        temperatureChart.destroy();
    }

    if (humidityChart) {
        humidityChart.destroy();
    }

    const datasetsTemperature = [];
    const datasetsHumidite = [];

    const couleurs = {
        SALON: "#e74c3c",
        CHAMBRE: "#3498db",
        EXTERIEUR: "#27ae60"
    };

    for (const piece of PIECES) {

        const mesuresPiece = mesures.filter(
            m => m.piece === piece
        );

        if (mesuresPiece.length === 0) {
            continue;
        }

        datasetsTemperature.push({
            label: piece,
            data: mesuresPiece.map(m => ({
                x: new Date(m.date_mesure).getTime(),
                y: m.temperature
            })),
            borderColor: couleurs[piece],
            backgroundColor: couleurs[piece],
            fill: false,
            pointRadius: 0,
            pointHoverRadius: 5,
            tension: 0.2
        });

        datasetsHumidite.push({
            label: piece,
            data: mesuresPiece.map(m => ({
                x: new Date(m.date_mesure).getTime(),
                y: m.humidite
            })),
            borderColor: couleurs[piece],
            backgroundColor: couleurs[piece],
            fill: false,
            pointRadius: 0,
            pointHoverRadius: 5,
            tension: 0.2
        });
    }

    const instants = [
        ...new Set(
            mesures.map(
                m => new Date(m.date_mesure).getTime()
            )
        )
    ].sort((a, b) => a - b);

    const labels = instants.map(
        timestamp => heureParis(timestamp)
    );

    function convertirDatasets(datasets) {

        return datasets.map(dataset => {

            const valeurs = new Map(
                dataset.data.map(
                    point => [point.x, point.y]
                )
            );

            return {
                ...dataset,
                data: instants.map(
                    instant => valeurs.get(instant) ?? null
                ),
                spanGaps: true
            };
        });
    }

    temperatureChart = new Chart(
        document.getElementById("temperatureChart"),
        {
            type: "line",
            data: {
                labels,
                datasets: convertirDatasets(
                    datasetsTemperature
                )
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: {
                    mode: "index",
                    intersect: false
                }
            }
        }
    );

    humidityChart = new Chart(
        document.getElementById("humidityChart"),
        {
            type: "line",
            data: {
                labels,
                datasets: convertirDatasets(
                    datasetsHumidite
                )
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: {
                    mode: "index",
                    intersect: false
                }
            }
        }
    );
}


// =====================================================
// RESUME JOURNALIER MIN / MAX
// =====================================================

function afficherResume(mesures) {

    const container =
        document.getElementById("dailySummary");

    container.innerHTML = "";

    for (const piece of PIECES) {

        const donnees = mesures.filter(
            m => m.piece === piece
        );

        if (donnees.length === 0) {
            continue;
        }

        const temperatures = donnees
            .map(m => m.temperature)
            .filter(Number.isFinite);

        const humidites = donnees
            .map(m => m.humidite)
            .filter(Number.isFinite);

        if (!temperatures.length || !humidites.length) {
            continue;
        }

        const titre = document.createElement("h3");
        titre.textContent = piece;

        const temp = document.createElement("p");
        temp.textContent =
            `Température : ${Math.min(...temperatures)} °C → ${Math.max(...temperatures)} °C`;

        const hum = document.createElement("p");
        hum.textContent =
            `Humidité : ${Math.min(...humidites)} % → ${Math.max(...humidites)} %`;

        container.append(titre, temp, hum);
    }

    if (!container.children.length) {
        container.textContent =
            "Aucune donnée pour cette journée.";
    }
}


// =====================================================
// VERIFICATION DES JOURS VOISINS
// =====================================================

async function jourContientMesures(dateString) {

    const debut = debutJourUTC(dateString);

    const fin = debutJourUTC(
        ajouterJours(dateString, 1)
    );

    const { data, error } = await db
        .from("temperatures")
        .select("id")
        .gte("date_mesure", debut)
        .lt("date_mesure", fin)
        .limit(1);

    if (error) {
        throw error;
    }

    return data.length > 0;
}


// =====================================================
// NAVIGATION ENTRE LES JOURS
// =====================================================

async function actualiserNavigation(dateSelectionnee) {

    const precedent = ajouterJours(
        dateSelectionnee, -1
    );

    const suivant = ajouterJours(
        dateSelectionnee, 1
    );

    const [hasPrevious, hasNext] =
        await Promise.all([
            jourContientMesures(precedent),
            jourContientMesures(suivant)
        ]);

    const previousLink =
        document.getElementById("previousDay");

    const nextLink =
        document.getElementById("nextDay");

    previousLink.hidden = !hasPrevious;
    nextLink.hidden = !hasNext;

    previousLink.href =
        `?date=${precedent}`;

    nextLink.href =
        `?date=${suivant}`;
}


// =====================================================
// CHARGEMENT PRINCIPAL
// =====================================================

async function chargerDashboard() {

    const params =
        new URLSearchParams(window.location.search);

    const dateSelectionnee =
        params.get("date") || dateLocaleISO();

    document.getElementById("selectedDate").value =
        dateSelectionnee;

    try {

        const mesures =
            await recupererMesures(dateSelectionnee);

        afficherCartes(mesures);

        afficherGraphiques(mesures);

        afficherResume(mesures);

        await actualiserNavigation(dateSelectionnee);

    } catch (error) {

        console.error(
            "Erreur Supabase :",
            error
        );

        document.getElementById("sensorCards").textContent =
            "Impossible de charger les mesures depuis Supabase.";
    }
}


// =====================================================
// EVENEMENTS
// =====================================================

document.addEventListener("DOMContentLoaded", async () => {

    const dateInput =
        document.getElementById("selectedDate");

    dateInput.addEventListener("change", () => {

        const date = dateInput.value;

        if (date) {
            window.location.href = `?date=${date}`;
        }

    });

    const loginForm =
        document.getElementById("loginForm");

    loginForm.addEventListener("submit", async (event) => {

        event.preventDefault();

        const email =
            document.getElementById("loginEmail").value;

        const password =
            document.getElementById("loginPassword").value;

        await connecterUtilisateur(email, password);
    });

    // Vérification de la session au chargement
    await verifierSession();

});