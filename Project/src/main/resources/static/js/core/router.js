/**
 * Clean Laundry Client-Side Router
 *
 * Handles page navigation, browser history,
 * active navigation links and page cleanup.
 */

export function createRouter({ container, routes }) {

    if (!container) {
        throw new Error("Router container is required.");
    }

    let cleanupPage = null;
    let lastUrl = window.location.pathname + window.location.search + window.location.hash;
    let started = false;


    /* =========================
       1. Match Route
    ========================= */

    function matchRoute(pathname) {

        const currentParts = pathname
            .split("/")
            .filter(Boolean);

        for (const route of routes) {

            const routeParts = route.path
                .split("/")
                .filter(Boolean);

            if (routeParts.length !== currentParts.length) {
                continue;
            }

            const params = {};
            let matched = true;

            for (let i = 0; i < routeParts.length; i++) {

                const expected = routeParts[i];
                const actual = currentParts[i];

                if (expected.startsWith(":")) {

                    try {
                        params[expected.slice(1)] =
                            decodeURIComponent(actual);
                    } catch {
                        matched = false;
                        break;
                    }

                } else if (expected !== actual) {

                    matched = false;
                    break;
                }
            }

            if (matched) {
                return { route, params };
            }
        }

        return null;
    }


    /* =========================
       2. Active Navigation
    ========================= */

    function updateNavigation(pathname) {

        const links = document.querySelectorAll(
            ".sidebar-navigation a[data-route]"
        );

        let activeLink = null;

        for (const link of links) {

            const path = link.dataset.route;

            const exactMatch = pathname === path;

            const childMatch =
                path !== "/" &&
                pathname.startsWith(`${path}/`);

            if (
                (exactMatch || childMatch) &&
                (!activeLink ||
                    path.length > activeLink.dataset.route.length)
            ) {
                activeLink = link;
            }

            link.classList.remove("active");
            link.removeAttribute("aria-current");
        }

        if (activeLink) {

            activeLink.classList.add("active");
            activeLink.setAttribute("aria-current", "page");
        }
    }


    /* =========================
       3. Page Not Found
    ========================= */

    function showNotFound() {

        const section = document.createElement("section");
        section.className = "empty-state";

        const heading = document.createElement("h2");
        heading.className = "empty-state-title";
        heading.textContent = "Page not found";

        const description = document.createElement("p");
        description.className = "empty-state-description";
        description.textContent =
            "The page you requested could not be found.";

        const homeLink = document.createElement("a");
        homeLink.href = "/";
        homeLink.dataset.route = "/";
        homeLink.className = "button button-primary";
        homeLink.textContent = "Go to Dashboard";

        section.append(heading, description, homeLink);
        container.append(section);
    }


    /* =========================
       4. Render Current Page
    ========================= */

    function render({ focus = false } = {}) {

        if (typeof cleanupPage === "function") {
            cleanupPage();
        }

        cleanupPage = null;

        container.replaceChildren();

        if (window.location.pathname === "/index.html") {
            window.history.replaceState({}, "", "/" + window.location.search + window.location.hash);
        }
        const pathname = window.location.pathname;
        lastUrl = pathname + window.location.search + window.location.hash;
        const match = matchRoute(pathname);

        updateNavigation(pathname);

        if (!match) {

            document.title = "Page not found | Clean Laundry";
            showNotFound();

        } else {

            const { route, params } = match;

            document.title =
                `${route.title} | Clean Laundry`;

            const query = new URLSearchParams(
                window.location.search
            );

            const cleanup = route.mount(
                container,
                {
                    ...params,
                    query
                }
            );

            if (typeof cleanup === "function") {
                cleanupPage = cleanup;
            }
        }

        if (focus) {
            container.setAttribute("tabindex", "-1");
            container.focus({ preventScroll: true });
            window.scrollTo(0, 0);
        }
        document.dispatchEvent(new Event("laundry:navigate"));
    }


    /* =========================
       5. Navigate
    ========================= */

    function navigate(path) {

        const url = new URL(
            path,
            window.location.href
        );

        if (url.origin !== window.location.origin) {
            return;
        }

        const destination =
            url.pathname + url.search + url.hash;

        const current =
            window.location.pathname +
            window.location.search +
            window.location.hash;

        if (!document.dispatchEvent(new Event("laundry:before-navigate", {cancelable: true}))) return;

        if (destination !== current) {
            window.history.pushState(
                {},
                "",
                destination
            );
        }

        render({ focus: true });
    }


    /* =========================
       6. Handle Navigation Links
    ========================= */

    function handleLinkClick(event) {

        if (
            event.defaultPrevented ||
            event.button !== 0 ||
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey ||
            event.altKey
        ) {
            return;
        }

        const link = event.target.closest(
            "a[data-route]"
        );

        if (!link) {
            return;
        }

        if (
            link.hasAttribute("download") ||
            (link.target && link.target !== "_self")
        ) {
            return;
        }

        const url = new URL(link.href);

        if (url.origin !== window.location.origin) {
            return;
        }

        event.preventDefault();

        navigate(url.pathname + url.search + url.hash);
    }


    /* =========================
       7. Browser Back / Forward
    ========================= */

    function handleHistoryChange() {
        if (!document.dispatchEvent(new Event("laundry:before-navigate", {cancelable: true}))) {
            window.history.pushState({}, "", lastUrl);
            return;
        }
        render({ focus: true });
    }


    /* =========================
       8. Start Router
    ========================= */

    function start() {

        if (started) {
            return;
        }

        started = true;

        document.addEventListener(
            "click",
            handleLinkClick
        );

        window.addEventListener(
            "popstate",
            handleHistoryChange
        );

        render();
    }


    /* =========================
       9. Stop Router
    ========================= */

    function stop() {

        if (!started) {
            return;
        }

        document.removeEventListener(
            "click",
            handleLinkClick
        );

        window.removeEventListener(
            "popstate",
            handleHistoryChange
        );

        if (typeof cleanupPage === "function") {
            cleanupPage();
        }

        cleanupPage = null;
        started = false;
    }


    return {
        start,
        stop,
        navigate
    };
}
