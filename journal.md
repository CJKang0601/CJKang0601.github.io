---
layout: default
title: Journal
permalink: /journal/
---
{%- assign posts = site.journal | sort: "date" | reverse -%}
{%- assign all_tags = "" | split: "" -%}
{%- for p in posts -%}{%- assign all_tags = all_tags | concat: p.tags -%}{%- endfor -%}
{%- assign all_tags = all_tags | uniq | sort -%}

<header class="page-header">
  <h1 class="page-title">Journal</h1>
  <p class="page-lede">Monthly notes, and thoughts on films and series.</p>
</header>

{%- if posts.size > 0 %}
{% include tag-filter.html tags=all_tags %}
{% include post-list.html posts=posts %}
{%- else %}
<p class="empty">Nothing here yet.</p>
{%- endif %}
