---
layout: default
title: Notes
permalink: /notes/
---
{%- assign posts = site.notes | sort: "date" | reverse -%}
{%- assign all_tags = "" | split: "" -%}
{%- for p in posts -%}{%- assign all_tags = all_tags | concat: p.tags -%}{%- endfor -%}
{%- assign all_tags = all_tags | uniq | sort -%}

<header class="page-header">
  <h1 class="page-title">Notes</h1>
  <p class="page-lede">Technical notes on papers, methods, and tools I'm learning.</p>
</header>

{%- if posts.size > 0 %}
{% include tag-filter.html tags=all_tags %}
{% include post-list.html posts=posts %}
{%- else %}
<p class="empty">Nothing here yet.</p>
{%- endif %}
