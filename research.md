---
layout: default
title: Research
permalink: /research/
---

<header class="page-header">
  <h1 class="page-title">Research</h1>
  <p class="page-lede">Multimodal learning and computer vision: noisy correspondence and person re-identification (ReID).</p>
</header>

<section class="section" id="publications">
  <h2>Publications</h2>
  <div class="card-list">
    {%- for p in site.data.publications %}
    <article class="card" id="{{ p.id }}">
      {%- if p.image %}
      {%- assign fig_url = p.links.first.url | default: "" %}
      <{% if fig_url != "" %}a href="{{ fig_url }}"{% else %}div{% endif %} class="card-figure"><img src="{{ p.image | relative_url }}" alt="{{ p.image_alt }}"{% if p.image_width %} width="{{ p.image_width }}" height="{{ p.image_height }}"{% endif %} loading="lazy"></{% if fig_url != "" %}a{% else %}div{% endif %}>
      {%- endif %}
      <div class="card-body">
        <div class="card-eyebrow">{{ p.venue }}{% if p.award %}<span class="card-award">{{ p.award }}</span>{% endif %}</div>
        <h3 class="card-title">{{ p.title }}</h3>
        <p class="card-authors">{{ p.authors }}</p>
        <p class="card-meta">{{ p.meta }}</p>
        {%- if p.links.size > 0 %}
        <p class="card-links">
          {%- for l in p.links %}
          <a href="{{ l.url }}">{{ l.label }}</a>
          {%- endfor %}
        </p>
        {%- endif %}
      </div>
    </article>
    {%- endfor %}
  </div>
</section>

<section class="section" id="projects">
  <h2>Side Projects</h2>
  <p class="section-lede">Small tools, experiments, and things I build outside my main research work.</p>
  <div class="card-list">
    {%- for p in site.data.projects %}
    <article class="card card-project" id="{{ p.id }}">
      {%- if p.image %}
      <a class="card-media" href="{{ p.url }}"><img src="{{ p.image | relative_url }}" alt="{{ p.image_alt }}"{% if p.image_width %} width="{{ p.image_width }}" height="{{ p.image_height }}"{% endif %} loading="lazy"></a>
      {%- endif %}
      <div class="card-body">
        <div class="card-eyebrow">{{ p.venue }}</div>
        <h3 class="card-title">{{ p.title }}</h3>
        <p class="card-meta">{{ p.summary }}</p>
        <p class="card-links">
          {%- for l in p.links %}
          <a href="{{ l.url }}">{{ l.label }}</a>
          {%- endfor %}
        </p>
      </div>
    </article>
    {%- endfor %}
  </div>
</section>

<section class="section" id="honors">
  <h2>Honors &amp; Awards</h2>
  <ol class="timeline">
    <li><span class="tl-when">2026</span><span class="tl-what"><strong>3rd Place</strong>, VReID-XFD Workshop, WACV 2026</span></li>
    <li><span class="tl-when">2025</span><span class="tl-what"><strong>5th Place</strong>, SMP Challenge (Video Track), ACM MM 2025</span></li>
    <li><span class="tl-when">2024</span><span class="tl-what"><strong>1st Place</strong>, AI for Agriculture Competition, ICPR 2024</span></li>
  </ol>
</section>

<section class="section" id="education">
  <h2>Education</h2>
  <ol class="timeline">
    <li><span class="tl-when">Mar – Aug 2027</span><span class="tl-what"><strong>Exchange Student, Institute for Informatics</strong>, Ludwig-Maximilians-Universität München (LMU Munich), Germany</span></li>
    <li><span class="tl-when">2025 – Present</span><span class="tl-what"><strong>M.S. in Data Science</strong>, National Cheng Kung University</span></li>
    <li><span class="tl-when">2019 – 2023</span><span class="tl-what"><strong>B.S. in Statistics and Information Science</strong>, Fu Jen Catholic University</span></li>
  </ol>
</section>
