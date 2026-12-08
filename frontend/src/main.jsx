import { createRoot } from "react-dom/client";
import Account from "./Account";
import Dashboard from "./Dashboard";
import { DeleteJob, RenameJob } from "./JobForms";
import Report from "./Report";
import Studio from "./Studio";
import { PageContext, Token } from "./shared";

function Header({ page, user, username }) {
  const current = page === "dashboard" ? "page" : ["report", "delete_job"].includes(page) ? "location" : undefined;
  return <header><nav><a className="brand" href="/"><i className="mark" aria-hidden="true" />Garis Main</a>
    {user && <>
      <div className="app-links"><a href="/" aria-current={current}>Analisis</a><a href="/studio" aria-current={page === "studio" ? "page" : undefined}>Studio Taktik</a></div>
      <div className="navside"><button className="profile-trigger" popoverTarget="account-menu" aria-label="Menu akun" title="Menu akun">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M4 21v-2a8 6 0 0 1 16 0v2" strokeLinecap="round"/></svg>
      </button><div id="account-menu" popover="auto"><small>Nama pengguna</small><strong>{username}</strong>
        <form action="/keluar" method="post"><Token /><button className="quiet">Keluar</button></form>
      </div></div>
    </>}
  </nav></header>;
}

const data = JSON.parse(document.getElementById("page-data").textContent);
const pages = { account: Account, dashboard: Dashboard, studio: Studio, report: Report, rename_job: RenameJob, delete_job: DeleteJob };
const Page = pages[data.page];
createRoot(document.getElementById("root")).render(<PageContext.Provider value={data}>
  <Header {...data} /><main>{data.messages.map((message, i) => <p className="alert" role="alert" key={i}>{message}</p>)}
    <Page {...data} />
  </main>
</PageContext.Provider>);
