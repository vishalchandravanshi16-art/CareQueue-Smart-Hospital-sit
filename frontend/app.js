const API = "http://127.0.0.1:8000/api";
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
let token = localStorage.getItem("cq_token") || "";
let me = JSON.parse(localStorage.getItem("cq_user") || "null");
let currentTab = "patient-overview";
let slide = 0;
const heroSlides = [
 "https://images.unsplash.com/photo-1586773860418-d37222d8fce3?auto=format&fit=crop&w=1800&q=85",
 "https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=1800&q=85",
 "https://images.unsplash.com/photo-1551601651-2a8555f1a136?auto=format&fit=crop&w=1800&q=85"
];
function toast(msg){const el=$("#toast");el.textContent=msg;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2800)}
function show(view){$$(".view").forEach(v=>v.classList.add("hidden"));$("#"+view+"View").classList.remove("hidden");window.scrollTo(0,0)}
function authHeaders(){return {"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})}}
async function api(path,opts={}){let r;try{r=await fetch(API+path,{...opts,headers:{...authHeaders(),...(opts.headers||{})}})}catch(e){throw new Error("Backend se connection nahi ho raha. Terminal 1 check karein.")}let d=await r.json().catch(()=>({detail:"Unexpected server response"}));if(!r.ok)throw new Error(d.detail||"Request failed");return d}
function saveSession(data){token=data.access_token;me=data.user;localStorage.setItem("cq_token",token);localStorage.setItem("cq_user",JSON.stringify(me));updateNav()}
function clearSession(){token="";me=null;localStorage.removeItem("cq_token");localStorage.removeItem("cq_user");updateNav()}
function updateNav(){const logged=!!token&&!!me;$("#publicNav").classList.toggle("hidden",logged);$("#userNav").classList.toggle("hidden",!logged);$("#navUser").textContent=logged?me.name:"";if(logged){show(me.role==="admin"?"admin":"patient");if(me.role==="admin")loadAdmin("admin-overview");else loadPatient("patient-overview")}else show("home")}
function authPage(mode) {
    const isAdmin = mode.startsWith("admin-");
    const isReg = mode === "register" || mode === "admin-register";
    const adminReg = mode === "admin-register";

    show("auth");

    $("#authForm").innerHTML = `
        ${!isAdmin
            ? `<div class="eyebrow dark">PATIENT ACCESS</div>`
            : `<div class="eyebrow dark">HOSPITAL STAFF ACCESS</div>`}

        <h2 class="form-title">
            ${isReg
                ? (adminReg ? "Create admin account" : "Patient registration")
                : (isAdmin ? "Admin sign in" : "Patient sign in")}
        </h2>

        <p class="form-sub">
            ${isReg
                ? (adminReg
                    ? "Register your hospital admin account using the invitation code."
                    : "Register with your Gmail/email and patient details.")
                : (isAdmin
                    ? "Sign in to manage hospital operations."
                    : "Sign in to view your appointments and queue.")}
        </p>

        <form id="authFormEl">

            ${isReg ? `
                <label class="field">
                    <span>FULL NAME</span>
                    <input name="name" required minlength="2"
                    placeholder="Patient full name">
                </label>

                <label class="field">
                    <span>FATHER'S NAME</span>
                    <input name="father_name" required
                    placeholder="Father's name">
                </label>
            ` : ""}

            <label class="field">
                <span>EMAIL ADDRESS (GMAIL)</span>
                <input name="email" type="email" required
                placeholder="name@gmail.com">
            </label>

            ${isReg ? `
                <label class="field">
                    <span>MOBILE NUMBER</span>
                    <input name="phone" required minlength="10"
                    maxlength="15" placeholder="Mobile number">
                </label>

                <label class="field">
                    <span>VILLAGE / TOWN</span>
                    <input name="village" required>
                </label>

                <label class="field">
                    <span>DISTRICT</span>
                    <input name="district" required>
                </label>

                <label class="field">
                    <span>DATE OF BIRTH</span>
                    <input name="date_of_birth" type="date" required>
                </label>
            ` : ""}

            <label class="field">
                <span>PASSWORD</span>
                <input name="password" type="password" required
                minlength="${adminReg ? 10 : isReg ? 8 : 1}">
            </label>

            ${adminReg ? `
                <label class="field">
                    <span>ADMIN INVITATION CODE</span>
                    <input name="invite_code" type="password" required>
                </label>
            ` : ""}

            <button class="btn btn-primary full" type="submit">
                ${isReg ? "Continue to OTP verification" : "Sign in securely"} →
            </button>

        </form>

        <div class="form-foot">
            ${isAdmin
                ? (adminReg
                    ? `Already have an admin account?
                       <button class="text-btn" data-action="admin-login">Admin sign in</button>`
                    : `Need an admin account?
                       <button class="text-btn" data-action="admin-register">Create admin account</button>`)
                : (isReg
                    ? `Already registered?
                       <button class="text-btn" data-action="login">Patient login</button>`
                    : `New patient?
                       <button class="text-btn" data-action="register">Register</button>
                       ·
                       <button class="text-btn" data-action="forgot-password">Forgot password?</button>`)}
        </div>
    `;

    $("#authFormEl").addEventListener("submit", async e => {
        e.preventDefault();

        const f = Object.fromEntries(new FormData(e.target));

        try {
            if (isReg && !adminReg) {
                patientRegistrationFlow(f);
                return;
            }

            const endpoint = adminReg
                ? "/auth/register-admin"
                : "/auth/login";

            const d = await api(endpoint, {
                method: "POST",
                body: JSON.stringify(f)
            });

            // OTP response ko user/session check se pehle handle karein
            if (d && d.otp_required) {

                const otpEmail = d.email || f.email;

                modal(`
                    <h3>Verify your email</h3>

                    <p>
                        A 6-digit OTP has been sent to
                        <b>${esc(otpEmail)}</b>.
                        Check your inbox and spam folder.
                    </p>

                    <form id="loginOtpForm">

                        <label class="field">
                            <span>EMAIL OTP</span>
                            <input
                                name="otp"
                                inputmode="numeric"
                                pattern="[0-9]{6}"
                                maxlength="6"
                                minlength="6"
                                autocomplete="one-time-code"
                                required>
                        </label>

                        <div class="modal-actions">
                            <button type="button"
                                class="mini-btn"
                                data-action="close-modal">
                                Cancel
                            </button>

                            <button class="btn btn-primary"
                                type="submit">
                                Verify & sign in
                            </button>
                        </div>

                    </form>
                `);

                const otpForm = $("#loginOtpForm");

                otpForm.onsubmit = async ev => {
                    ev.preventDefault();

                    const otp = String(
                        new FormData(otpForm).get("otp") || ""
                    ).trim();

                    if (!/^[0-9]{6}$/.test(otp)) {
                        toast("Please enter the 6-digit OTP.");
                        return;
                    }

                    const submitButton =
                        otpForm.querySelector('button[type="submit"]');

                    submitButton.disabled = true;
                    submitButton.textContent = "Verifying...";

                    try {
                        const verified = await api("/auth/login-otp", {
                            method: "POST",
                            body: JSON.stringify({
                                email: otpEmail,
                                otp: otp
                            })
                        });

                        if (
                            !verified ||
                            !verified.access_token ||
                            !verified.user
                        ) {
                            throw new Error(
                                "Invalid login response from server."
                            );
                        }

                        if (isAdmin && verified.user.role !== "admin") {
                            throw new Error(
                                "This account does not have admin access."
                            );
                        }

                        if (!isAdmin && verified.user.role === "admin") {
                            throw new Error(
                                "Please use Admin sign in."
                            );
                        }

                        closeModal();
                        saveSession(verified);

                        toast(
                            "Welcome, " +
                            (verified.user.name || otpEmail)
                        );

                    } catch (err) {
                        toast(err.message);

                        submitButton.disabled = false;
                        submitButton.textContent = "Verify & sign in";
                    }
                };

                return;
            }

            // Normal login response validation
            if (!d || !d.user || !d.access_token) {
                throw new Error(
                    "Invalid login response from server. Check backend."
                );
            }

            if (isAdmin && d.user.role !== "admin") {
                throw new Error(
                    "This account does not have admin access."
                );
            }

            if (!isAdmin && d.user.role === "admin") {
                throw new Error(
                    "Please use Admin sign in."
                );
            }

            saveSession(d);
            toast("Welcome, " + (d.user.name || f.email));

        } catch (err) {
            toast(err.message);
        }
    });
}
function paymentPanel(amount, title, onPaid, extra=""){
 modal(CareQueuePayment.markup(amount,esc(title),false).replace("</h3>","</h3>"+extra));
 $("#demoPaidBtn").onclick=async()=>{closeModal();await onPaid()};
}
function tokenPaymentPanel(amount,title,emergency,bookingData){
 modal(CareQueuePayment.markup(amount,esc(title),true));
 $("#paymentProofForm").onsubmit=async e=>{
   e.preventDefault();
   const fd=new FormData(e.target), file=fd.get("payment_proof");
   if(!file||!file.type.startsWith("image/")){toast("Please choose payment screenshot");return}
   if(file.size>5*1024*1024){toast("Screenshot must be under 5 MB");return}
   const reader=new FileReader();
   reader.onload=async()=>{
     try{
       const payload={...bookingData,is_emergency:emergency,utr_number:String(fd.get("utr_number")).trim(),payment_proof_base64:reader.result};
       const d=await api("/tickets",{method:"POST",body:JSON.stringify(payload)});
       closeModal();toast("Payment proof submitted. Token: "+d.token);setTab("patient-tickets");
     }catch(err){toast(err.message)}
   };
   reader.readAsDataURL(file);
 };
}
async function patientRegistrationFlow(form){
 try{
   await api("/auth/register-otp",{method:"POST",body:JSON.stringify({email:form.email})});
   modal(`<h3>Email OTP verification</h3><p>A 6-digit OTP has been sent to <b>${esc(form.email)}</b>. Check your inbox and spam folder.</p><form id="regOtpForm"><label class="field"><span>ENTER EMAIL OTP</span><input name="otp" inputmode="numeric" maxlength="6" minlength="6" required></label><div class="modal-actions"><button type="button" class="mini-btn" data-action="close-modal">Cancel</button><button class="btn btn-primary">Verify OTP</button></div></form>`);
   $("#regOtpForm").onsubmit=async e=>{
     e.preventDefault();const otp=String(new FormData(e.target).get("otp")).trim();
     try{
       await api("/auth/check-registration-otp",{method:"POST",body:JSON.stringify({email:form.email,otp})});
       closeModal();
       paymentPanel(100,"Patient registration payment",async()=>{
         try{const d=await api("/auth/register",{method:"POST",body:JSON.stringify({...form,otp})});saveSession(d);toast("Registration complete.");}
         catch(err){toast(err.message)}
       },"<p class='muted'>Registration/token charge: ₹100</p>");
     }catch(err){toast(err.message)}
   };
 }catch(err){toast(err.message)}
}


function forgotPasswordPage(){
  show("auth");

  $("#authForm").innerHTML=`
    <div class="eyebrow dark">ACCOUNT RECOVERY</div>
    <h2 class="form-title">Forgot password?</h2>
    <p class="form-sub">Enter your registered email to receive a password reset OTP.</p>

    <form id="forgotForm">
      <label class="field">
        <span>REGISTERED EMAIL</span>
        <input name="email" type="email" required placeholder="name@gmail.com">
      </label>
      <button class="btn btn-primary full" type="submit">Send OTP</button>
    </form>

    <div class="form-foot">
      <button class="text-btn" data-action="login">Back to patient login</button>
    </div>
  `;

  $("#forgotForm").onsubmit=async e=>{
    e.preventDefault();

    const email=String(new FormData(e.target).get("email")).trim().toLowerCase();

    try{
      const d=await api("/auth/forgot-password",{
        method:"POST",
        body:JSON.stringify({email})
      });

      modal(`
        <h3>Verify Email OTP</h3>
        <p>A password reset OTP has been sent to <b>${esc(email)}</b>. Check your inbox and spam folder.</p>

        <form id="resetForm">
          <label class="field">
            <span>EMAIL OTP</span>
            <input name="otp" inputmode="numeric" pattern="[0-9]{6}"
              maxlength="6" minlength="6" autocomplete="one-time-code" required>
          </label>

          <label class="field">
            <span>NEW PASSWORD</span>
            <input name="new_password" type="password"
              minlength="8" autocomplete="new-password" required>
          </label>

          <label class="field">
            <span>CONFIRM NEW PASSWORD</span>
            <input name="confirm_password" type="password"
              minlength="8" autocomplete="new-password" required>
          </label>

          <div class="modal-actions">
            <button type="button" class="mini-btn" data-action="close-modal">Cancel</button>
            <button class="btn btn-primary" type="submit">Reset Password</button>
          </div>
        </form>
      `);

      $("#resetForm").onsubmit=async ev=>{
        ev.preventDefault();

        const f=Object.fromEntries(new FormData(ev.target));

        if(f.new_password!==f.confirm_password){
          toast("Passwords do not match.");
          return;
        }

        if(!/^[0-9]{6}$/.test(f.otp)){
          toast("Please enter a valid 6-digit OTP.");
          return;
        }

        try{
          await api("/auth/reset-password",{
            method:"POST",
            body:JSON.stringify({
              email,
              otp:f.otp,
              new_password:f.new_password
            })
          });

          closeModal();
          toast("Password reset successfully. Please sign in.");
          authPage("login");

        }catch(err){
          toast(err.message);
        }
      };

    }catch(err){
      toast(err.message);
    }
  };
}

function stat(label,value,sub=""){return `<div class="stat-card"><small>${label}</small><strong>${value}</strong><small>${sub}</small></div>`}
function setTab(tab){currentTab=tab;$$(".side-link").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));if(me?.role==="admin")loadAdmin(tab);else loadPatient(tab)}
async function loadPatient(tab){if(!me)return;$("#patientGreeting").textContent="Hello, "+me.name.split(" ")[0];const root=$("#patientContent");root.innerHTML='<div class="empty">Loading your account…</div>';try{
 if(tab==="patient-book"){
 const deps=await api("/departments");
 if(!deps.length){root.innerHTML='<div class="panel"><div class="empty">No active departments are available right now. Please contact hospital staff.</div></div>';return}
 const doctorInfo=d=>`<div class="doctor-info-grid"><div><small>ASSIGNED DOCTOR</small><strong>${d.doctor_name?"Dr. "+esc(d.doctor_name):"Not assigned yet"}</strong></div><div><small>SPECIALIZATION</small><strong>${esc(d.specialization||"Not specified")}</strong></div><div><small>ROOM NUMBER</small><strong>${d.room_number?"Room "+esc(d.room_number):"To be assigned"}</strong></div><div><small>AVERAGE CONSULTATION</small><strong>${d.avg_minutes} minutes</strong></div><div class="doctor-description"><small>DEPARTMENT / DOCTOR DETAILS</small><p>${esc(d.description||"No additional details provided by hospital staff.")}</p></div></div>`;
 root.innerHTML=`<div class="panel"><div class="panel-head"><h3>Book a new token</h3><span class="muted">Choose your department</span></div><form id="bookingForm"><label class="field"><span>DEPARTMENT</span><select name="department_id" id="bookingDepartment" required>${deps.map((d,i)=>`<option value="${d.id}" ${i===0?"selected":""}>${esc(d.name)} · approx. ${d.avg_minutes} min</option>`).join("")}</select></label><section class="doctor-info-panel" id="bookingDoctorInfo">${doctorInfo(deps[0])}</section><div class="booking-fee" id="bookingFee"></div><label class="field"><span>VISIT TYPE</span><select name="is_emergency" id="visitType"><option value="false">Normal token · ₹100</option><option value="true">Emergency token · ₹500</option></select></label><label class="field"><span>REASON FOR VISIT (OPTIONAL)</span><textarea name="reason" rows="3" maxlength="250" placeholder="Brief reason for consultation"></textarea></label><button class="btn btn-primary" type="submit">Continue to payment →</button></form></div><div class="muted">Your token will appear as Pending until hospital staff confirms it.</div>`;
 const deptSelect=$("#bookingDepartment"),info=$("#bookingDoctorInfo");
 const updateBookingInfo=()=>{const selected=deps.find(d=>d.id===Number(deptSelect.value));if(selected){info.innerHTML=doctorInfo(selected);const emergency=$("#visitType").value==="true";$("#bookingFee").innerHTML=`<b>Pay now (token fee):</b> ₹${emergency?500:100} &nbsp; <b>Doctor consultation fee:</b> ₹${selected.consultation_fee||0} (pay separately at hospital)`}};
 deptSelect.addEventListener("change",updateBookingInfo);$("#visitType").addEventListener("change",updateBookingInfo);updateBookingInfo();
 $("#bookingForm").onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));const emergency=f.is_emergency==="true";const selected=deps.find(d=>d.id===Number(f.department_id));const total=emergency?500:100;tokenPaymentPanel(total,emergency?"Emergency token payment":"Token payment",emergency,{...f,department_id:Number(f.department_id)})};return}
 if(tab==="patient-notifications"){const ns=await api("/my/notifications");root.innerHTML=`<div class="panel"><div class="panel-head"><h3>Notifications</h3></div>${ns.length?ns.map(n=>`<div class="notice-row"><p>${esc(n.message)}</p><small>${esc(n.created_at)} · ${n.is_read?"Read":"New"}</small></div>`).join(""):'<div class="empty">No notifications yet.</div>'}</div>`;return}
 const tickets=await api("/my/tickets");
 if(tab==="patient-tickets"){root.innerHTML=`<div class="panel"><div class="panel-head"><h3>My tokens</h3><button class="btn btn-primary" data-tab="patient-book">＋ Book token</button></div>${ticketCards(tickets)}</div>`;return}
 const active=tickets.filter(t=>["Pending","Confirmed","Serving"].includes(t.status));root.innerHTML=`<div class="stats-grid">${stat("ACTIVE TOKENS",active.length,"Your ongoing bookings")}${stat("TOTAL BOOKINGS",tickets.length,"All your visits")}${stat("CONFIRMED",tickets.filter(t=>t.status==="Confirmed").length,"Ready in queue")}${stat("COMPLETED",tickets.filter(t=>t.status==="Completed").length,"Consultations done")}</div><div class="panel"><div class="panel-head"><h3>Your active queue</h3><button class="text-btn" data-tab="patient-tickets">View all →</button></div>${ticketCards(active.slice(0,3))}</div><div class="panel"><h3>Quick actions</h3><p class="muted">Book a new department token or check your previous bookings.</p><button class="btn btn-primary" data-tab="patient-book">Book a token →</button></div>`;
 }catch(e){root.innerHTML=`<div class="empty">${esc(e.message)}</div>`}}
function ticketCards(items){if(!items.length)return '<div class="empty">No tokens found. Book your first appointment to get started.</div>';return `<div class="ticket-grid">${items.map(t=>`<article class="ticket-card"><div class="ticket-token">${esc(t.token)}</div><h3>${esc(t.department_name)}</h3><div class="ticket-doctor-details"><p><b>Doctor:</b> ${t.doctor_name?"Dr. "+esc(t.doctor_name):"Not assigned"}</p><p><b>Specialization:</b> ${esc(t.specialization||"—")}</p><p><b>Room:</b> ${t.room_number?"Room "+esc(t.room_number):"To be assigned"}</p><p><b>Appointment date:</b> ${esc(t.appointment_date||"Awaiting confirmation")}</p><p><b>Appointment time:</b> ${esc(t.appointment_time||"To be scheduled")}</p></div><span class="pill ${t.status}">${esc(t.status)}</span><p><b>${t.is_emergency?"Emergency":"Normal"} visit</b> · Token fee: ₹${t.payment_amount||100} · Doctor fee: ₹${t.consultation_fee||0} (hospital) · Payment: ${esc(t.payment_status||"Pending")}</p><p><b>UTR:</b> ${esc(t.utr_number||"—")}</p><div class="ticket-meta"><span>Queue position: <b>${t.queue_position||"—"}</b></span><span>Est. wait: <b>${t.estimated_wait_minutes||0} min</b></span></div><p class="muted">${esc(t.reason||"General consultation")}</p>${t.department_description?`<p class="muted">${esc(t.department_description)}</p>`:""}</article>`).join("")}</div>`}
async function loadAdmin(tab){if(!me||me.role!=="admin")return;const root=$("#adminContent");root.innerHTML='<div class="empty">Loading hospital data…</div>';try{
 if(tab==="admin-departments"){const ds=await api("/admin/departments");root.innerHTML=`<div class="panel"><div class="panel-head"><h3>Department management</h3><button class="btn btn-primary" data-action="add-dept">＋ Add department</button></div><div class="dept-grid">${ds.map(d=>`<div class="dept-card"><h4>${esc(d.name)} ${d.active?"":"(Inactive)"}</h4><p><b>Doctor:</b> ${d.doctor_name? "Dr. "+esc(d.doctor_name):"Not assigned"}</p><p><b>Specialization:</b> ${esc(d.specialization||"—")}</p><p><b>Room:</b> ${esc(d.room_number||"—")}</p><p>${esc(d.description)}</p><strong>${d.avg_minutes} min / patient</strong><p><b>Doctor fee:</b> ₹${d.consultation_fee||0}</p><div class="table-actions" style="margin-top:13px"><button class="mini-btn" data-action="edit-dept" data-id="${d.id}">Edit</button><button class="mini-btn danger" data-action="delete-dept" data-id="${d.id}">Delete</button></div></div>`).join("")}</div></div>`;return}
 if(tab==="admin-patients"){const ps=await api("/admin/patients");root.innerHTML=`<div class="panel"><div class="panel-head"><h3>Registered patients</h3><span class="muted">${ps.length} accounts</span></div><div class="table-wrap"><table><thead><tr><th>PATIENT</th><th>FATHER</th><th>EMAIL</th><th>PHONE</th><th>VILLAGE / DISTRICT</th><th>ACTIONS</th></tr></thead><tbody>${ps.map(p=>`<tr><td>${esc(p.name)}</td><td>${esc(p.father_name||"—")}</td><td>${esc(p.email)}</td><td>${esc(p.phone)}</td><td>${esc(p.village||"—")} / ${esc(p.district||"—")}</td><td><div class="table-actions"><button class="mini-btn" data-action="edit-patient" data-id="${p.id}">Edit</button><button class="mini-btn danger" data-action="delete-patient" data-id="${p.id}">Deactivate</button></div></td></tr>`).join("")}</tbody></table></div></div>`;return}
 if(tab==="admin-queue"){const ts=await api("/admin/tickets");root.innerHTML=`<div class="panel"><div class="panel-head"><h3>Queue & token control</h3><div><button class="mini-btn danger" data-action="bulk-delete">Delete selected</button> <button class="mini-btn" data-action="refresh">↻ Refresh</button></div></div>${ticketTable(ts,true)}</div>`;return}
 const [o,ts]=await Promise.all([api("/admin/overview"),api("/admin/tickets")]);root.innerHTML=`<div class="stats-grid">${stat("TODAY'S TOKENS",o.today_tokens,"All departments")}${stat("WAITING",o.waiting,"Pending + confirmed")}${stat("NOW SERVING",o.serving,"Currently in consultation")}${stat("COMPLETED",o.completed,"Today's completed visits")}</div><div class="panel"><div class="panel-head"><h3>Department load</h3><span class="muted">${o.patients} registered patients</span></div><div class="dept-grid">${o.departments.map(d=>`<div class="dept-card"><h4>${esc(d.name)}</h4><p>${d.queue_count||0} patients currently in queue</p><strong>${d.avg_minutes} min average consultation</strong></div>`).join("")}</div></div><div class="panel"><div class="panel-head"><h3>Recent queue activity</h3><div><button class="mini-btn danger" data-action="bulk-delete">Delete selected</button> <button class="text-btn" data-tab="admin-queue">Manage queue →</button></div></div>${ticketTable(ts.slice(0,50),true)}</div>`;
 }catch(e){root.innerHTML=`<div class="empty">${esc(e.message)}</div>`}}
function ticketTable(ts,admin){if(!ts.length)return '<div class="empty">No tokens yet. Patient bookings will appear here.</div>';return `<div class="table-wrap"><table><thead><tr><th><input type="checkbox" id="selectAllTickets" aria-label="Select all tokens"></th><th>TOKEN</th><th>PATIENT</th><th>DEPARTMENT / DOCTOR</th><th>ROOM</th><th>APPOINTMENT</th><th>STATUS</th><th>PAYMENT</th>${admin?'<th>QUEUE CONTROLS</th>':''}</tr></thead><tbody>${ts.map(t=>`<tr><td><input type="checkbox" class="ticket-select" value="${t.id}" aria-label="Select token ${esc(t.token)}"></td><td><b>${esc(t.token)}</b></td><td>${esc(t.patient_name)}<br><small>${esc(t.patient_phone||"")}</small></td><td>${esc(t.department_name)}<br><small>${t.doctor_name?"Dr. "+esc(t.doctor_name):"Doctor not assigned"}</small></td><td>${t.room_number?"Room "+esc(t.room_number):"—"}</td><td>${esc(t.appointment_date||"Not set")}<br><small>${esc(t.appointment_time||"Time not set")}</small></td><td><span class="pill ${t.status}">${t.status}</span></td><td>₹${t.payment_amount||100}<br><small>Doctor fee: ₹${t.consultation_fee||0} · ${t.is_emergency?"Emergency":"Normal"} · ${esc(t.payment_status||"Demo")}</small><br><small>UTR: ${esc(t.utr_number||"—")}</small>${t.payment_proof_path?`<br><a href="http://127.0.0.1:8000/uploads/${encodeURIComponent(t.payment_proof_path)}" target="_blank" rel="noopener">View proof</a>`:""}</td>${admin?`<td><div class="table-actions"><button class="mini-btn" data-action="edit-ticket" data-id="${t.id}" data-next-status="Confirmed">Confirm</button><button class="mini-btn primary" data-action="ticket-status" data-id="${t.id}" data-status="Serving">Call</button><button class="mini-btn" data-action="ticket-status" data-id="${t.id}" data-status="Completed">Done</button><button class="mini-btn" data-action="edit-ticket" data-id="${t.id}">Edit</button><button class="mini-btn danger" data-action="delete-ticket" data-id="${t.id}">×</button></div></td>`:''}</tr>`).join("")}</tbody></table></div>`}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function modal(html){$("#modalBody").innerHTML=html;$("#modal").classList.remove("hidden")}
function closeModal(){$("#modal").classList.add("hidden")}
async function action(el){const a=el.dataset.action,id=Number(el.dataset.id);try{
 if(a==="login"||a==="register"||a==="admin-login"||a==="admin-register"){authPage(a);return}
 if(a==="forgot-password"){forgotPasswordPage();return}
 if(a==="home"){show("home");return}
 if(a==="logout"){clearSession();toast("Signed out successfully");return}
 if(a==="close-modal"){closeModal();return}
 if(a==="refresh"){loadAdmin("admin-queue");return}
 if(a==="bulk-delete"){const ids=$$(".ticket-select:checked").map(x=>Number(x.value));if(!ids.length){toast("Select at least one token");return}if(!confirm(`Delete ${ids.length} selected tokens?`))return;await api("/admin/tickets/bulk-delete",{method:"POST",body:JSON.stringify({ticket_ids:ids})});toast(`${ids.length} tokens deleted`);loadAdmin("admin-queue");return}
 if(a==="add-dept"||a==="edit-dept"){let d={name:"",doctor_name:"",specialization:"",room_number:"",description:"",avg_minutes:10,active:true};if(a==="edit-dept"){d=(await api("/admin/departments")).find(x=>x.id===id);if(!d)throw Error("Department not found")}modal(`<h3>${a==="add-dept"?"Add department & doctor":"Edit department & doctor"}</h3><form id="deptForm"><label class="field"><span>DEPARTMENT NAME</span><input name="name" required value="${esc(d.name)}" placeholder="e.g. Cardiology"></label><label class="field"><span>DOCTOR NAME</span><input name="doctor_name" value="${esc(d.doctor_name||"")}" placeholder="e.g. Rahul Kumar"></label><label class="field"><span>SPECIALIZATION (DOCTOR KIS CHEEZ KE SPECIALIST HAIN)</span><input name="specialization" value="${esc(d.specialization||"")}" placeholder="e.g. Heart Specialist"></label><label class="field"><span>ROOM NUMBER</span><input name="room_number" value="${esc(d.room_number||"")}" placeholder="e.g. 205"></label><label class="field"><span>DESCRIPTION</span><textarea name="description" rows="3" placeholder="Department and doctor details">${esc(d.description)}</textarea></label><label class="field"><span>AVERAGE CONSULTATION (MINUTES)</span><input name="avg_minutes" type="number" min="3" max="120" value="${d.avg_minutes}" required></label><label class="field"><span>DOCTOR CONSULTATION FEE (₹)</span><input name="consultation_fee" type="number" min="0" max="100000" value="${d.consultation_fee||0}" required></label><label><input type="checkbox" name="active" ${d.active?"checked":""}> Active department</label><div class="modal-actions"><button type="button" class="mini-btn" data-action="close-modal">Cancel</button><button class="btn btn-primary">Save department</button></div></form>`);$("#deptForm").onsubmit=async e=>{e.preventDefault();let f=Object.fromEntries(new FormData(e.target));f.avg_minutes=Number(f.avg_minutes);f.consultation_fee=Number(f.consultation_fee);f.active=e.target.active.checked;await api(a==="add-dept"?"/admin/departments":`/admin/departments/${id}`,{method:a==="add-dept"?"POST":"PUT",body:JSON.stringify(f)});closeModal();toast("Department and doctor details saved");loadAdmin("admin-departments")};return}
 if(a==="delete-dept"){if(!confirm("Delete this department? Departments with ticket history cannot be deleted; deactivate them instead."))return;await api(`/admin/departments/${id}`,{method:"DELETE"});toast("Department deleted");loadAdmin("admin-departments");return}
 if(a==="ticket-status"){await api(`/admin/tickets/${id}`,{method:"PATCH",body:JSON.stringify({status:el.dataset.status})});toast("Token status updated");loadAdmin(currentTab);return}
 if(a==="delete-ticket"){if(!confirm("Delete this ticket?"))return;await api(`/admin/tickets/${id}`,{method:"DELETE"});toast("Ticket deleted");loadAdmin(currentTab);return}
 if(a==="edit-ticket"){const ts=await api("/admin/tickets"),t=ts.find(x=>x.id===id),ds=await api("/admin/departments");modal(`<h3>Edit token ${esc(t.token)}</h3><p class="muted">Patient: ${esc(t.patient_name)} · Mobile: ${esc(t.patient_phone||"—")}</p><form id="ticketForm"><label class="field"><span>STATUS</span><select name="status">${["Pending","Confirmed","Serving","Completed","Cancelled"].map(s=>`<option ${(el.dataset.nextStatus||t.status)===s?"selected":""}>${s}</option>`).join("")}</select></label><label class="field"><span>DEPARTMENT</span><select name="department_id">${ds.map(d=>`<option value="${d.id}" ${d.id===t.department_id?"selected":""}>${esc(d.name)}</option>`).join("")}</select></label><label class="field"><span>REASON</span><input name="reason" value="${esc(t.reason)}"></label><label class="field"><span>APPOINTMENT DATE</span><input name="appointment_date" type="date" value="${esc(t.appointment_date||"")}" required></label><label class="field"><span>APPOINTMENT TIME</span><input name="appointment_time" type="time" value="${esc(t.appointment_time||"")}" required></label><div class="modal-actions"><button type="button" class="mini-btn" data-action="close-modal">Cancel</button><button class="btn btn-primary">Update token</button></div></form>`);$("#ticketForm").onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));f.department_id=Number(f.department_id);await api(`/admin/tickets/${id}`,{method:"PATCH",body:JSON.stringify(f)});closeModal();toast("Token updated");loadAdmin("admin-queue")};return}
 if(a==="edit-patient"){const ps=await api("/admin/patients"),p=ps.find(x=>x.id===id);modal(`<h3>Edit patient</h3><p class="muted">For this prototype, set a new temporary password as part of the update.</p><form id="patientForm"><label class="field"><span>NAME</span><input name="name" required value="${esc(p.name)}"></label><label class="field"><span>EMAIL</span><input name="email" type="email" required value="${esc(p.email)}"></label><label class="field"><span>PHONE</span><input name="phone" required value="${esc(p.phone)}"></label><label class="field"><span>NEW PASSWORD (MIN 8)</span><input name="password" type="password" minlength="8" required></label><div class="modal-actions"><button type="button" class="mini-btn" data-action="close-modal">Cancel</button><button class="btn btn-primary">Save changes</button></div></form>`);$("#patientForm").onsubmit=async e=>{e.preventDefault();await api(`/admin/patients/${id}`,{method:"PUT",body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});closeModal();toast("Patient updated");loadAdmin("admin-patients")};return}
 if(a==="delete-patient"){if(!confirm("Deactivate this patient account? Historical tickets will be retained."))return;await api(`/admin/patients/${id}`,{method:"DELETE"});toast("Patient account deactivated");loadAdmin("admin-patients");return}
 }catch(e){toast(e.message)}}
document.addEventListener("change",e=>{if(e.target.id==="selectAllTickets"){$$(".ticket-select").forEach(x=>x.checked=e.target.checked)}});
document.addEventListener("click",e=>{const el=e.target.closest("[data-action],[data-tab],[data-view]");if(!el)return;if(el.dataset.tab){setTab(el.dataset.tab);return}if(el.dataset.view==="home"){show("home");return}if(el.dataset.action)action(el)});
$("#modal").addEventListener("click",e=>{if(e.target.id==="modal")closeModal()});
$$(".slide-dots button").forEach((b,i)=>b.addEventListener("click",()=>setSlide(i)));
function setSlide(i){slide=i;$(".hero").style.backgroundImage=`url('${heroSlides[i]}')`;$$(".slide-dots button").forEach((b,j)=>b.classList.toggle("active",j===i))}
setInterval(()=>{if(!$("#homeView").classList.contains("hidden"))setSlide((slide+1)%heroSlides.length)},2200);
if(token&&me){updateNav();}else{show("home");}
