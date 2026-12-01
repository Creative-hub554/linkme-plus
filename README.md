# LinkMe+

The application source and configuration live in `PostBase-project/`.
Run these commands from this repository's root:

```powershell
npm install
npm run dev
```

Open the local URL printed by the development server. Copy
`PostBase-project/.env.example` to `PostBase-project/.env.local` and configure
the required services before using features that need authentication or data.

The root package forwards `build`, `preview`, `typecheck`, `lint`, and `test`
to the application. Additional scripts, including deployment and database
operations, are available in `PostBase-project/package.json`; run those from
the application directory. See `PostBase-project/CONTRIBUTING.md` for development
guidance and `PostBase-project/docs/DEPLOYMENT.md` for deployment procedures.
