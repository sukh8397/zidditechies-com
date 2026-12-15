const redirects = {
  "/work": "/work.html",
  "/services": "/services.html",
  "/approach": "/approach.html",
  "/about": "/about.html",
  "/contact": "/contact.html",
  "/privacy": "/privacy.html",
  "/terms": "/terms.html",
  "/case-studies/raja-products": "/case-studies/raja-products.html",
  "/case-studies/shauna-lane": "/case-studies/shauna-lane.html",
  "/case-studies/terra-cotta-tutoring": "/case-studies/terra-cotta-tutoring.html",
  "/case-studies/daughters-of-the-ganges": "/case-studies/daughters-of-the-ganges.html",
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const target = redirects[url.pathname];
    if (target) {
      return Response.redirect(new URL(target, url).toString(), 301);
    }
    return env.ASSETS.fetch(request);
  },
};
