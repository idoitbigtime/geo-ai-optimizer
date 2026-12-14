# תבניות JSON-LD

כללים:
- משתמשים רק ב-schema.org סטנדרטי. אין "סכמת AI".
- כל ערך מגיע מהפרופיל או מהאתר. שדה שאין לו ערך מאומת משמיטים. לא ממציאים דירוגים, ביקורות, שעות או קואורדינטות.
- תוכן הסכמה חייב להופיע גם בעמוד עצמו (מחיר, שאלות ותשובות, שעות).
- מקשרים ל-`@id` שתוסף ה-SEO כבר מייצר. ב-Yoast הארגון הוא בדרך כלל `https://DOMAIN/#organization`. מאמתים את הערך בפועל בפלט הסקריפט (`jsonld.entities[].id`) לפני שמשתמשים בו.
- הסכמה חייבת להיות ב-HTML הגולמי ולא להיות מוזרקת דרך Tag Manager.
- כל תבנית מוצגת למשתמש עם הערכים האמיתיים לפני הטמעה.

## LocalBusiness (עמוד הבית בלבד)

אפשר להחליף את `LocalBusiness` בתת-סוג מדויק יותר כשקיים (למשל `Dentist`, `Restaurant`, `LegalService`).

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "LocalBusiness",
  "@id": "https://DOMAIN/#localbusiness",
  "parentOrganization": { "@id": "https://DOMAIN/#organization" },
  "name": "שם העסק",
  "alternateName": "Business Name",
  "url": "https://DOMAIN/",
  "image": "LOGO_URL",
  "telephone": "+972-0-0000000",
  "address": {
    "@type": "PostalAddress",
    "streetAddress": "רחוב ומספר",
    "addressLocality": "עיר",
    "postalCode": "0000000",
    "addressCountry": "IL"
  },
  "geo": { "@type": "GeoCoordinates", "latitude": 0.0, "longitude": 0.0 },
  "openingHoursSpecification": [
    { "@type": "OpeningHoursSpecification", "dayOfWeek": ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"], "opens": "09:00", "closes": "18:00" }
  ],
  "sameAs": ["PROFILE_URL_1", "PROFILE_URL_2"]
}
</script>
```

## Service (בעמוד השירות עצמו)

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Service",
  "name": "שם השירות",
  "description": "תיאור קצר, זהה במהותו לטקסט שבעמוד",
  "serviceType": "סוג השירות",
  "areaServed": { "@type": "Country", "name": "IL" },
  "provider": { "@id": "https://DOMAIN/#organization" },
  "url": "PAGE_URL"
}
</script>
```

## Person (מחבר או בעל העסק, כשהתוסף לא מייצר)

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Person",
  "@id": "https://DOMAIN/#/schema/person/SLUG",
  "name": "שם מלא",
  "alternateName": "Full Name",
  "jobTitle": "תפקיד",
  "worksFor": { "@id": "https://DOMAIN/#organization" },
  "url": "AUTHOR_PAGE_URL",
  "sameAs": ["LINKEDIN_URL"]
}
</script>
```

## FAQPage (רק כשהשאלות והתשובות מופיעות בעמוד)

עדיף הבלוק המובנה של תוסף ה-SEO. ידנית:

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "mainEntity": [
    { "@type": "Question", "name": "השאלה כפי שהיא מופיעה בעמוד?",
      "acceptedAnswer": { "@type": "Answer", "text": "התשובה כפי שהיא מופיעה בעמוד." } }
  ]
}
</script>
```

## Product
לא כותבים ידנית בחנות WooCommerce או Shopify. בודקים שהפלטפורמה מייצרת `offers` עם `price`, `priceCurrency` ו-`availability`, ו-`aggregateRating` רק כשיש ביקורות אמיתיות באתר.

## הטמעה בוורדפרס
- תוסף להוספת קוד (למשל WPCode): snippet מסוג HTML, מיקום ב-header, עם תנאי שמגביל אותו לעמוד המסוים.
- שם ה-snippet: `GEO - <סוג> - <עמוד>`, כדי שאפשר יהיה לזהות ולכבות אותו. רושמים ביומן השינויים.

## אימות
1. search.google.com/test/rich-results: בלי שגיאות.
2. validator.schema.org: בלי שגיאות.
3. הרצה חוזרת של `scripts/audit.js`: הישות מופיעה פעם אחת, ב-HTML הגולמי, ואין `parseErrors`.
