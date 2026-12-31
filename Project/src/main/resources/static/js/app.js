/**
 * Clean Laundry Application
 *
 * Entry point for navigation, search
 * and frontend initialization.
 */
import { mountCustomers } from "./pages/customers.js";
import { mountDashboard } from "./pages/dashboard.js";
import { mountNavigation } from "./components/navigation.js";
import { createRouter } from "./core/router.js";


/* =========================
   1. DOM Elements
========================= */

const mainContent = document.getElementById("main-content");

const searchForm = document.getElementById("order-search-form");

const searchInput = document.getElementById("order-search");


/* =========================
   2. Temporary Page Renderer
========================= */

/**
 * Temporary page until its dedicated
 * screen module is implemented.
 */

function createPlaceholderPage(title, description) {

    return function mount(container) {

        const screen = document.createElement("section");
        screen.className = "screen";

        const heading = document.createElement("div");
        heading.className = "page-heading";

        const headingContent = document.createElement("div");

        const titleElement = document.createElement("h2");
        titleElement.textContent = title;

        const descriptionElement = document.createElement("p");
        descriptionElement.textContent = description;

        headingContent.append(
            titleElement,
            descriptionElement
        );

        heading.append(headingContent);


        const card = document.createElement("div");
        card.className = "card";

        const message = document.createElement("p");

        message.className = "text-secondary";
        message.textContent =
            "This screen will be available in a later development step.";

        card.append(message);

        screen.append(heading, card);

        container.append(screen);

        return function cleanup() {
            screen.remove();
        };
    };
}


/* =========================
   3. Dashboard Placeholder
========================= */



/* =========================
   4. Application Routes
========================= */

const routes = [

    {
    path: "/",
    title: "Dashboard",
    mount: mountDashboard
    },

    {
        path: "/orders/new",
        title: "New Order",
        mount: createPlaceholderPage(
            "New Order",
            "Create a new laundry order."
        )
    },

    {
        path: "/orders",
        title: "All Orders",
        mount: createPlaceholderPage(
            "All Orders",
            "Search and review laundry orders."
        )
    },

    {
        path: "/orders/:id",
        title: "Order Details",
        mount: createPlaceholderPage(
            "Order Details",
            "Review order items, bills and progress."
        )
    },

    {
        path: "/work",
        title: "Pending Work",
        mount: createPlaceholderPage(
            "Pending Work",
            "Track laundry processing tasks."
        )
    },

    {
        path: "/ready",
        title: "Ready for Handover",
        mount: createPlaceholderPage(
            "Ready for Handover",
            "Review orders ready for collection."
        )
    },

    {
        path: "/customers",
        title: "Customers",
        mount: mountCustomers
    },

    {
        path: "/customers/:id",
        title: "Customer Details",
        mount: createPlaceholderPage(
            "Customer Details",
            "Review customer information and history."
        )
    },

    {
        path: "/storage",
        title: "Storage",
        mount: createPlaceholderPage(
            "Storage",
            "Manage package storage locations."
        )
    },

    {
        path: "/payments",
        title: "Payments",
        mount: createPlaceholderPage(
            "Payments",
            "Review and record payment receipts."
        )
    },

    {
        path: "/fulfillment",
        title: "Pickup and Delivery",
        mount: createPlaceholderPage(
            "Pickup and Delivery",
            "Track pickup and delivery jobs."
        )
    },

    {
        path: "/reports",
        title: "Reports",
        mount: createPlaceholderPage(
            "Reports",
            "View business summaries."
        )
    },

    {
        path: "/services",
        title: "Services and Rates",
        mount: createPlaceholderPage(
            "Services and Rates",
            "Manage the laundry service catalogue."
        )
    },

    {
        path: "/settings",
        title: "Settings",
        mount: createPlaceholderPage(
            "Settings",
            "Manage shop preferences."
        )
    },

    {
        path: "/settings/backup",
        title: "Backup and Restore",
        mount: createPlaceholderPage(
            "Backup and Restore",
            "Review local backup options."
        )
    }

];


/* =========================
   5. Initialize Router
========================= */

const router = createRouter({

    container: mainContent,

    routes: routes

});


/* =========================
   6. Global Order Search
========================= */

function handleOrderSearch(event) {

    event.preventDefault();

    const searchText = searchInput.value.trim();

    const query = new URLSearchParams();

    if (searchText) {
        query.set("q", searchText);
    }

    const queryString = query.toString();

    const destination = queryString
        ? `/orders?${queryString}`
        : "/orders";

    router.navigate(destination);
}


/* =========================
   7. Sync Search With URL
========================= */

function syncSearchInput() {

    const currentUrl = new URL(window.location.href);

    if (currentUrl.pathname === "/orders") {

        searchInput.value =
            currentUrl.searchParams.get("q") || "";

    } else {

        searchInput.value = "";
    }
}


/* =========================
   8. Start Application
========================= */

function initializeApp() {

    searchForm.addEventListener(
        "submit",
        handleOrderSearch
    );
    mountNavigation();
    router.start();

    syncSearchInput();


    // Update search when using Back or Forward.
    window.addEventListener(
        "popstate",
        syncSearchInput
    );


    // Update search after sidebar navigation.
    document.addEventListener("click", (event) => {

        const link = event.target.closest("a[data-route]");

        if (link) {
            syncSearchInput();
        }

    });
}


/* =========================
   9. Application Startup
========================= */

initializeApp();