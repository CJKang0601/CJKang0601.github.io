---
layout: default
title: About
page_class: page-home
---

<section class="hero">
  <button class="portrait" type="button" aria-label="Swap photo" title="Tap to swap photo">
    <img class="portrait-main" src="{{ '/assets/images/portrait_v2-600.jpg' | relative_url }}" width="600" height="800" alt="Cheng-Jun Kang">
    <img class="portrait-alt" src="{{ '/assets/images/portrait-graduation.jpg' | relative_url }}" width="599" height="828" alt="Cheng-Jun Kang in graduation gown" loading="lazy">
  </button>
  <div class="hero-text">
    <h1 class="hero-title">Hi, I'm <span class="nowrap">Cheng-Jun.</span></h1>
    <p class="hero-lede">I study multimodal learning and computer vision at NCKU, and spend the rest of my time with films, books, and notes. Always exploring.</p>
    {% include social-links.html %}
  </div>
</section>

<section class="section prose" markdown="1">

## About

I am a Master's student at the [Institute of Data Science](https://ds.ncku.edu.tw/), [National Cheng Kung University (NCKU)](https://www.ncku.edu.tw/), advised by Prof. [Chih-Chung Hsu](https://cchsu.info/wordpress/). I am a member of the [Advanced Computer Vision Lab (ACVLAB)](https://sites.google.com/view/acvlab). From March to August 2027, I will be an exchange student at [LMU Munich](https://www.lmu.de/en/).

My research focuses on multimodal learning and computer vision, with particular interests in noisy correspondence and person re-identification (ReID).

Previously, I received my B.S. in Statistics and Information Science from [Fu Jen Catholic University](https://www.fju.edu.tw/), where I worked with Prof. [Hao-Chiang Shao](https://scholar.google.com/citations?user=SusSwgoAAAAJ&hl=zh-TW).

</section>

<section class="section">
<div class="prose" markdown="1">

## Outside work

When I'm not doing research, I enjoy watching films. Check out my [Letterboxd](https://letterboxd.com/{{ site.letterboxd_username }}/)!
{% if site.goodreads_url != "" and site.goodreads_url %}What I'm reading lives on [Goodreads]({{ site.goodreads_url }}).{% endif %}

I'm also an NBA fan, and I'm slowly finding my way into photography. Someday I hope to travel more and photograph the world.

</div>
{% include recently-watched.html %}
</section>

{%- comment -%}
  Recent updates: merge papers, projects, notes, blog posts and reviews into
  "YYYY-MM-DD|Type|Title|URL" strings, sort them, and show the newest six.
{%- endcomment -%}
{%- assign items = "" | split: "" -%}
{%- for p in site.data.publications -%}
  {%- capture e -%}{{ p.date | date: "%Y-%m-%d" }}|Paper|{{ p.title }}|{{ '/research/' | relative_url }}#{{ p.id }}{%- endcapture -%}
  {%- assign items = items | push: e -%}
{%- endfor -%}
{%- for p in site.data.projects -%}
  {%- capture e -%}{{ p.date | date: "%Y-%m-%d" }}|Project|{{ p.title }}|{{ '/research/' | relative_url }}#{{ p.id }}{%- endcapture -%}
  {%- assign items = items | push: e -%}
{%- endfor -%}
{%- for d in site.notes -%}
  {%- capture e -%}{{ d.date | date: "%Y-%m-%d" }}|Note|{{ d.title }}|{{ d.url | relative_url }}{%- endcapture -%}
  {%- assign items = items | push: e -%}
{%- endfor -%}
{%- comment -%} Only the three latest Letterboxd reviews, so papers and notes still show. {%- endcomment -%}
{%- assign blog_sorted = site.blog | sort: "date" | reverse -%}
{%- assign lb_count = 0 -%}
{%- for d in blog_sorted -%}
  {%- if d.source == "letterboxd" -%}
    {%- if lb_count >= 3 -%}{%- continue -%}{%- endif -%}
    {%- assign lb_count = lb_count | plus: 1 -%}
    {%- assign kind = "Review" -%}
  {%- elsif d.tags contains "film" -%}{%- assign kind = "Film" -%}{%- elsif d.tags contains "monthly" -%}{%- assign kind = "Monthly" -%}{%- else -%}{%- assign kind = "Blog" -%}{%- endif -%}
  {%- capture e -%}{{ d.date | date: "%Y-%m-%d" }}|{{ kind }}|{{ d.title }}|{{ d.url | relative_url }}{%- endcapture -%}
  {%- assign items = items | push: e -%}
{%- endfor -%}
{%- assign items = items | sort | reverse -%}

<section class="section">
  <h2>Recent updates</h2>
  <ol class="updates">
    {%- for item in items limit: 6 %}
    {%- assign f = item | split: "|" %}
    <li>
      <a href="{{ f[3] }}">
        <span class="update-kind kind-{{ f[1] | downcase }}">{{ f[1] }}</span>
        <span class="update-title">{{ f[2] }}</span>
        <time class="update-date" datetime="{{ f[0] }}">{{ f[0] | date: "%b %Y" }}</time>
      </a>
    </li>
    {%- endfor %}
  </ol>
  <p class="section-more">
    <a href="{{ '/research/' | relative_url }}">Research</a>
    <a href="{{ '/notes/' | relative_url }}">Notes</a>
    <a href="{{ '/blog/' | relative_url }}">Blog</a>
  </p>
</section>

{% include visitor-globe.html %}

{%- comment -%} The little walking figure (desktop only). {%- endcomment -%}
<script defer src="{{ '/assets/js/mini-me.js' | relative_url }}?v={{ site.time | date: '%s' }}"></script>
