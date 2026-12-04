(function () {
    // Portrait: hover swaps on devices with a mouse (pure CSS);
    // on touch screens a tap toggles .is-swapped.
    document.querySelectorAll(".portrait").forEach(function (el) {
        el.addEventListener("click", function () {
            el.classList.toggle("is-swapped");
        });
    });

    // The swapped-in photo is fetched once the page has finished loading, so
    // it never competes with what is on screen first.
    function loadAlt() {
        document.querySelectorAll("img[data-src]").forEach(function (img) {
            img.src = img.getAttribute("data-src");
            img.removeAttribute("data-src");
        });
    }
    if (document.readyState === "complete") loadAlt();
    else window.addEventListener("load", loadAlt);

    // Tag filter on list pages: the URL hash (#film) picks the tag.
    var filter = document.querySelector(".tag-filter");
    if (!filter) return;

    var items = document.querySelectorAll(".post-item");
    var links = filter.querySelectorAll("[data-filter]");

    function apply() {
        var tag = decodeURIComponent(location.hash.slice(1));
        links.forEach(function (a) {
            a.classList.toggle("is-active", a.getAttribute("data-filter") === tag);
        });
        items.forEach(function (li) {
            var tags = (li.getAttribute("data-tags") || "").split(" ");
            li.hidden = tag !== "" && tags.indexOf(tag) === -1;
        });
    }

    filter.addEventListener("click", function (e) {
        var a = e.target.closest("[data-filter]");
        if (!a) return;
        e.preventDefault();
        var tag = a.getAttribute("data-filter");
        history.replaceState(null, "", tag ? "#" + tag : location.pathname);
        apply();
    });

    window.addEventListener("hashchange", apply);
    apply();
})();
