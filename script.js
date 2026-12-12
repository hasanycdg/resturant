document.addEventListener("DOMContentLoaded", () => {
    document.documentElement.classList.add("js");

    const navToggle = document.querySelector(".nav-toggle");
    const nav = document.querySelector(".site-nav");
    const navLinks = document.querySelectorAll(".site-nav a");
    const yearTarget = document.getElementById("current-year");
    const revealElements = document.querySelectorAll("[data-reveal]");
    const body = document.body;
    const header = document.querySelector(".site-header");
    const updateHeader = () => header.classList.toggle("scrolled", window.scrollY > 24);
    updateHeader();
    window.addEventListener("scroll", updateHeader, { passive: true });

    const slides = [...document.querySelectorAll(".slides img")];
    if (slides.length) {
        let current = 0;
        const counter = document.querySelector(".controls b");
        document.querySelectorAll(".controls button").forEach((button, index) => {
            button.addEventListener("click", () => {
                slides[current].classList.remove("current");
                current = (current + (index ? 1 : -1) + slides.length) % slides.length;
                slides[current].classList.add("current");
                counter.textContent = String(current + 1).padStart(2, "0");
            });
        });

        const weekday = new Intl.DateTimeFormat("en-US", {
            weekday: "long", timeZone: "Europe/Vienna",
        });
        const schedule = [...document.querySelectorAll('script[type="application/ld+json"]')]
            .map(node => JSON.parse(node.textContent))
            .find(data => data["@type"] === "Restaurant").openingHoursSpecification;
        const updateHours = () => {
            const day = weekday.format(new Date());
            const today = schedule.find(slot => slot.dayOfWeek.includes(day));
            const english = document.documentElement.lang === "en";
            const hours = document.getElementById("hours");
            if (!today) {
                hours.textContent = english ? "Closed today" : "Heute Ruhetag";
                return;
            }
            hours.textContent = english
                ? "Today 11:30 am – " + (today.closes === "00:00" ? "midnight" : "11 pm")
                : "Heute " + today.opens + " – " + today.closes + " Uhr";
        };
        updateHours();
        document.addEventListener("hagis-language-change", updateHours);
        setInterval(updateHours, 60000);
    }


    if (navToggle && nav) {
        if (!nav.id) {
            nav.id = "primary-navigation";
        }
        navToggle.setAttribute("aria-controls", nav.id);
        navToggle.setAttribute("aria-expanded", "false");

        const closeNav = () => {
            nav.classList.remove("is-open");
            navToggle.classList.remove("is-active");
            navToggle.setAttribute("aria-expanded", "false");
        };

        navToggle.addEventListener("click", () => {
            const isOpen = nav.classList.toggle("is-open");
            navToggle.classList.toggle("is-active");
            navToggle.setAttribute("aria-expanded", isOpen ? "true" : "false");
        });

        navLinks.forEach((link) => {
            link.addEventListener("click", () => {
                closeNav();
            });
        });

        document.addEventListener("click", (event) => {
            const target = event.target;
            if (!(target instanceof Element)) {
                return;
            }
            if (!nav.contains(target) && !navToggle.contains(target)) {
                closeNav();
            }
        });

        document.addEventListener("keydown", (event) => {
            if (event.key === "Escape" && nav.classList.contains("is-open")) {
                closeNav();
                navToggle.focus();
            }
        });
    }

    if (body.classList.contains("home")) {
        const links = [...nav.querySelectorAll('a[href^="#"]')];
        const sections = links.map(link => document.querySelector(link.hash));
        const highlightSection = () => {
            const active = sections.findLastIndex(section =>
                section.getBoundingClientRect().top <= window.innerHeight * 0.4
            );
            links.forEach((link, index) => {
                if (index === active) link.setAttribute("aria-current", "location");
                else link.removeAttribute("aria-current");
            });
        };
        window.addEventListener("scroll", highlightSection, { passive: true });
        highlightSection();
    }

    if (yearTarget) {
        yearTarget.textContent = new Date().getFullYear();
    }

    if ("IntersectionObserver" in window) {
        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        entry.target.classList.add("is-visible");
                        observer.unobserve(entry.target);
                    }
                });
            },
            {
                threshold: 0,
            }
        );

        revealElements.forEach((el) => observer.observe(el));
    } else {
        revealElements.forEach((el) => el.classList.add("is-visible"));
    }

    if (body && body.classList.contains("menu-page")) {
        const searchInput = document.getElementById("menu-search");
        const filterButtons = document.querySelectorAll(".menu-chip");
        const categories = document.querySelectorAll(".menu-category");
        const emptyState = document.querySelector(".menu-empty");
        const state = {
            term: "",
            category: "all",
        };

        const normalize = (value) =>
            value
                .toLowerCase()
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "");

        const aliases = { doener: "döner kebap kebab", pizza: "pizza" };
        const applyFilters = () => {
            let totalMatches = 0;

            categories.forEach((category) => {
                const matchesCategory =
                    state.category === "all" ||
                    category.dataset.category === state.category;

                let categoryMatches = 0;

                category.querySelectorAll(".menu-item").forEach((item) => {
                    const text = normalize(item.textContent + " " + (aliases[category.dataset.category] || ""));
                    const matchesSearch = !state.term || text.includes(state.term);
                    const shouldShow = matchesCategory && matchesSearch;

                    item.style.display = shouldShow ? "" : "none";
                    if (shouldShow) {
                        categoryMatches += 1;
                        totalMatches += 1;
                    }
                });

                category.querySelectorAll(".menu-subcategory").forEach((group) => {
                    group.hidden = ![...group.querySelectorAll(".menu-item")].some(
                        (item) => item.style.display !== "none"
                    );
                });
                category.style.display = categoryMatches > 0 ? "" : "none";
            });

            document.querySelector(".menu-grid").classList.toggle(
                "single", [...categories].filter((category) => category.style.display !== "none").length === 1
            );
            if (emptyState) {
                emptyState.style.display = totalMatches === 0 ? "block" : "none";
            }
        };

        filterButtons.forEach((button) => {
            button.setAttribute("aria-pressed", String(button.classList.contains("is-active")));
            button.addEventListener("click", () => {
                filterButtons.forEach((btn) => {
                    btn.classList.remove("is-active");
                    btn.setAttribute("aria-pressed", String(btn === button));
                });
                button.classList.add("is-active");
                state.category = button.dataset.filter || "all";
                applyFilters();
            });
        });

        if (searchInput) {
            searchInput.addEventListener("input", () => {
                state.term = normalize(searchInput.value.trim());
                applyFilters();
            });
        }

        document.addEventListener("hagis-language-change", applyFilters);
        applyFilters();
    }
});
