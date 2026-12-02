---
layout: default
title: Blog
permalink: /blog/
---
{%- assign posts = site.blog | sort: "date" | reverse -%}
{%- assign all_tags = "" | split: "" -%}
{%- for p in posts -%}{%- assign all_tags = all_tags | concat: p.tags -%}{%- endfor -%}
{%- assign all_tags = all_tags | uniq | sort -%}

<header class="page-header">
  <h1 class="page-title">Blog</h1>
  <p class="page-lede">Monthly notes, and thoughts on films and series.{% if site.substack_url != "" and site.substack_url %} Longer posts are also on <a href="{{ site.substack_url }}">Substack</a>.{% endif %} Short film reviews sync from <a href="https://letterboxd.com/{{ site.letterboxd_username }}/">Letterboxd</a>.</p>
</header>

{%- if posts.size > 0 %}
{% include tag-filter.html tags=all_tags %}
{% include post-list.html posts=posts %}
{%- else %}
<p class="empty">Nothing here yet.</p>
{%- endif %}
