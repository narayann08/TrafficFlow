# Putting TrafficFlow online

Four parts, set up once: the backend, the website, the secrets for GitHub Actions, and the timer that starts each reading. The database stays on MongoDB Atlas throughout. To run everything on your own computer instead, see [Run it yourself](README.md#run-it-yourself).

1. **Backend:** Heroku, with the steps [below](#backend-on-heroku).
2. **Website (Vercel):** Import this repo with Root Directory `frontend`. Set `NEXT_PUBLIC_API_URL` to the backend's address, such as `https://<your-app>.herokuapp.com`. For live road colours on the maps, also set `NEXT_PUBLIC_TOMTOM_MAP_KEY`: a separate TomTom key, restricted to your website's domain, because visitors can see it. To use an address of your own instead of `<your-site>.vercel.app`, see [Your own domain](#your-own-domain).
3. **GitHub Actions:** Under Settings > Secrets and variables > Actions, set `MONGODB_URI`, `MONGODB_DB`, `TOMTOM_API_KEY`, `BACKEND_URL` and `ADMIN_TOKEN`. `collect.yml` and `train.yml` need them to run, and to tell the live API about a new model.
4. **Timer ([cron-job.org](https://cron-job.org)):** Every hour at `:07` and `:37` UTC, `POST` to GitHub's `workflow_dispatch` API for `collect.yml`. GitHub's own schedule runs late or not at all too often to rely on. Don't add a second timer that keeps the backend awake: it would use up the Eco hours, which all your apps share.

## Backend on Heroku

One Eco web dyno and nothing else: no worker, database or other paid add-on. The dyno sleeps after 30 minutes without visitors, and the next visitor waits while it starts.

1. Subscribe to the **Eco dynos plan** on Heroku's Billing page **first**. Even then, the first deploy can start a Basic dyno, which costs more. The `ps:scale` line in step 3 changes it to Eco.
2. Create an app in the Europe region. Under Settings > Config Vars, set:

   | Name | Value |
   |---|---|
   | `MONGODB_URI` | the Atlas connection string |
   | `MONGODB_DB` | `trafficflow` (without it, the API reads the empty `trafficflow_dev`) |
   | `ADMIN_TOKEN` | a new long random string, the same as in the GitHub secrets |
   | `CORS_ORIGINS` | `http://localhost:3000,https://<your-site>.vercel.app`, and your own domain if you have one |
   | `TRUSTED_PROXIES` | `0` for the first deploy, see step 5 |

3. Install the [Heroku CLI](https://devcenter.heroku.com/articles/heroku-cli) and deploy the committed code from the repo's main folder. `git subtree` sends only `backend/`, because Heroku looks for the app at the top level:

   ```powershell
   heroku login
   heroku git:remote -a <your-app>
   git subtree push --prefix backend heroku main
   heroku ps:scale web=1:eco
   heroku ps        # must show one web dyno, of type Eco
   ```

   If the push stops with `Authentication failed` although `heroku login` worked, Git is not using that login. Let the Heroku CLI hand it over:

   ```powershell
   git -c credential.helper= -c "credential.https://git.heroku.com.helper=!heroku git:credentials" subtree push --prefix backend heroku main
   ```

4. Open `https://<your-app>.herokuapp.com/api/health`. It should say `"status":"ok"` and `"db":"connected"`.
5. Open the website once and look in `heroku logs` for `X-Forwarded-For has N address(es)`. If N is 1, set `TRUSTED_PROXIES` to `1`. This switches on the limit per visitor.

To deploy again, repeat only the `git subtree push` line. It takes a minute or two, because it goes through the whole git history.

## Your own domain

This website is at `trafficflow.darbar.me`, a subdomain of a domain that already shows something else. The `vercel.app` address keeps working next to it.

1. **Vercel:** In the project, open Settings > Domains and add the subdomain. Vercel then shows the DNS record it needs.
2. **Where you bought the domain:** Add that record in the DNS settings. It is a `CNAME`. The host is only the first part (`trafficflow`), and the value is what Vercel shows. Vercel sets up `https` by itself once it sees the record.
3. **Heroku:** Add the new address to `CORS_ORIGINS`, after a comma: in small letters, with `https://` and no `/` at the end. Without it, the website opens but shows no numbers.
4. **TomTom:** Add the new domain to the whitelist of the map key. Without it, the roads on the maps have no colours.
5. **Vercel again:** Redeploy, so that `sitemap.xml` has the new address.
