/**
 * Clean Laundry Navigation
 *
 * Desktop: Sidebar remains visible.
 * Small screens: Menu opens and closes.
 */

export function mountNavigation() {

    const sidebar = document.getElementById("sidebar");

    const toggle = document.getElementById("menu-toggle");

    const navigation = document.getElementById("sidebar-navigation");

    if (!sidebar || !toggle || !navigation) {
        return () => {};
    }

    const smallScreen = window.matchMedia("(max-width: 800px)");


    /* =========================
       1. Update Menu State
    ========================= */

    function setMenuOpen(open) {

        navigation.hidden = !open;

        toggle.setAttribute(
            "aria-expanded",
            String(open)
        );

        toggle.textContent = open
            ? "Close menu"
            : "Open menu";
    }


    /* =========================
       2. Responsive Layout
    ========================= */

    function updateLayout() {

        if (smallScreen.matches) {

            toggle.hidden = false;

            const focusInside = navigation.contains(
                document.activeElement
            );

            if (focusInside) {
                toggle.focus();
            }

            setMenuOpen(false);

        } else {

            navigation.hidden = false;

            if (document.activeElement === toggle) {

                const activeLink =
                    navigation.querySelector('[aria-current="page"]');

                const firstLink =
                    navigation.querySelector("a");

                (activeLink || firstLink)?.focus();
            }

            toggle.hidden = true;

            toggle.setAttribute("aria-expanded", "true");
        }
    }


    /* =========================
       3. Toggle Button
    ========================= */

    function handleToggle() {

        const isOpen = !navigation.hidden;

        setMenuOpen(!isOpen);
    }


    /* =========================
       4. Close After Navigation
    ========================= */

    function handleNavigationClick(event) {

        const link = event.target.closest("a[data-route]");

        if (!link || !smallScreen.matches) {
            return;
        }

        if (
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey ||
            event.altKey
        ) {
            return;
        }

        setMenuOpen(false);

        // The router moves focus to the new page.
    }


    /* =========================
       5. Keyboard Support
    ========================= */

    function handleKeyDown(event) {

        if (
            event.key === "Escape" &&
            smallScreen.matches &&
            !navigation.hidden
        ) {

            setMenuOpen(false);

            toggle.focus();
        }
    }


    /* =========================
       6. Initialize
    ========================= */

    toggle.addEventListener("click", handleToggle);

    navigation.addEventListener(
        "click",
        handleNavigationClick
    );

    sidebar.addEventListener(
        "keydown",
        handleKeyDown
    );

    smallScreen.addEventListener(
        "change",
        updateLayout
    );

    updateLayout();


    /* =========================
       7. Cleanup
    ========================= */

    return function cleanup() {

        toggle.removeEventListener(
            "click",
            handleToggle
        );

        navigation.removeEventListener(
            "click",
            handleNavigationClick
        );

        sidebar.removeEventListener(
            "keydown",
            handleKeyDown
        );

        smallScreen.removeEventListener(
            "change",
            updateLayout
        );

        navigation.hidden = false;
        toggle.hidden = true;
    };
}