---
layout: default
title: Tags
permalink: /tags/
---
{%- assign docs = site.notes | concat: site.journal | sort: "date" | reverse -%}
{%- assign all_tags = "" | split: "" -%}
{%- for p in docs -%}{%- assign all_tags = all_tags | concat: p.tags -%}{%- endfor -%}
{%- assign all_tags = all_tags | uniq | sort -%}

<header class="page-header">
  <h1 class="page-title">Tags</h1>
  <p class="page-lede">Everything in Notes and Journal, grouped by tag.</p>
</header>

{%- if all_tags.size == 0 %}
<p class="empty">No tags yet.</p>
{%- else %}
<ul class="tag-list tag-cloud">
  {%- for tag in all_tags %}
  {%- assign n = 0 -%}
  {%- for p in docs -%}{%- if p.tags contains tag -%}{%- assign n = n | plus: 1 -%}{%- endif -%}{%- endfor %}
  <li><a class="tag" href="#{{ tag | slugify }}">#{{ tag }} <span class="tag-count">{{ n }}</span></a></li>
  {%- endfor %}
</ul>

{%- for tag in all_tags %}
<section class="section tag-section" id="{{ tag | slugify }}">
  <h2>#{{ tag }}</h2>
  {%- assign tagged = "" | split: "" -%}
  {%- for p in docs -%}{%- if p.tags contains tag -%}{%- assign tagged = tagged | push: p -%}{%- endif -%}{%- endfor %}
  {% include post-list.html posts=tagged %}
</section>
{%- endfor %}
{%- endif %}
