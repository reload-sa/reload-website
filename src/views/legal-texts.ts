import type { Locale } from "@/lib/locale-server";

/*
 * The words of the privacy policy and the terms, in Arabic and English. Both
 * languages say the same, and every sentence about data is what the product
 * does (drafted on 2026-12-24 from the code and the settings of its host).
 * When the product changes, change the sentence with it. A string is a
 * paragraph, an array is a list.
 */

export type LegalPageName = "privacy" | "terms";

interface LegalText {
  title: string;
  intro: string;
  sections: { heading: string; body: (string | string[])[] }[];
}

export const LEGAL_UPDATED: Record<Locale, string> = { ar: "29 ديسمبر 2026", en: "29 December 2026" };

export const LEGAL_TEXTS: Record<LegalPageName, Record<Locale, LegalText>> = {
  privacy: {
    ar: {
      title: "سياسة الخصوصية",
      intro: "ما البيانات التي تتعامل معها ريلود، ولماذا، وأين تذهب، ومن يعالجها معنا. www.reload.sa موقع تعريفي تطلب منه الشركات ديمو. والمنتج تطبيق جوال لموظف المبيعات (مساعد المبيعات)، يعمل فوق نظام إدارة العملاء (CRM) في شركته، ونبدأ بـZoho CRM، ويجهّزه فريق ريلود لكل شركة.",
      sections: [
        {
          heading: "من المسؤول عن بياناتك",
          body: [
            "إذا زرت موقعنا أو طلبت ديمو أو سجّلت شركتك، فريلود هي التي تقرر كيف تُستخدم بياناتك، وتجد ذلك في هذه الصفحة.",
            "إذا كنت موظف مبيعات، فشركتك هي التي تطلب إضافتك إلى ريلود. نعالج ما تقوله وتكتبه وسجل عملياتك لنقدّم لها الخدمة. ابدأ بها في أي طلب عن بياناتك، ونحن نساعدها في الرد عليك.",
            "أما بيانات عملاء شركتك في الـCRM، مثل الصفقات (الديلز) وحسابات العملاء، فهي لشركتك. نعالجها نيابة عنها، لننفّذ ما يطلبه موظف المبيعات.",
          ],
        },
        {
          heading: "الموقع وطلب الديمو",
          body: [[
            "نموذج «اطلب ديمو»: الاسم، وبريد العمل، والمنصب، واسم الشركة، ورقم الجوال، ونظام الـCRM الذي تستخدمه شركتك، ولغة الصفحة، وهل وصلت من رمز فعالية. نرسلها إلى بريد فريقنا ونحفظ نسخة في قائمة الطلبات، ليتواصل معك الفريق ويحدد موعد الديمو. وقد نرسل إلى بريدك تأكيدًا بوصول الطلب. الاسم والبريد والمنصب والشركة ورقم الجوال مطلوبة، ومن دونها لا يُرسل الطلب.",
            "الطلب لا ينشئ حسابًا ولا يفعّل المنتج. إذا قررت شركتك استخدام ريلود، يجهّز فريقنا دخولها معها.",
            "السجلات التقنية: تسجّل شركة الاستضافة وقت كل زيارة وصفحتها والدولة، وتعدّ الزوار بعنوان الإنترنت (IP)، لتشغيل الموقع وحمايته.",
          ]],
        },
        {
          heading: "حساب الشركة وموظفيها",
          body: [[
            "نموذج «سجّل شركتك» في عنوان التطبيق (app.reload.sa): اسم الشركة، وحجم فريق المبيعات، والاسم، ورقم الجوال، وبريد العمل، وكلها مطلوبة، ومعها لغة الصفحة. ويسأل النموذج أيضًا عن نظام الـCRM: لا يُرسل هذا الجواب إلينا، ولا يكتمل التسجيل إلا مع Zoho CRM. نحفظ التسجيل ونرسل إلى بريدك رابطًا تؤكد به أنه لك. إذا فتحته واخترت كلمة مرور أُنشئ حساب الشركة وحسابك. ويرى فريقنا التسجيل وقد يتواصل معك بشأنه، ومن ذلك على واتساب، أو يرسل لك رابط الدخول عليه إذا لم تصلك الرسالة. وإذا لم تؤكد بريدك حُذف التسجيل بعد نحو أسبوع، عند وصول تسجيل جديد. يبقى ما كتبته في تبويب متصفحك إلى أن تغلقه، ونستخدم عنوان الإنترنت (IP) لنحدّ من كثرة الإرسال، ولا نحفظه مع التسجيل.",
            "لا تُنشأ الحسابات من الموقع، والتسجيل وحده لا ينشئ حسابًا. يُنشأ حساب الشركة ومسؤولها عندما يؤكد بريده من الرابط، أو يجهّزه فريق ريلود، وترسل الشركة أو فريقنا رابط الدخول لكل موظف تختاره.",
            "الحساب: بريدك الإلكتروني، واسم شركتك، واسمك إذا كان لدينا، وكلمة المرور، ودورك في مساحة العمل: مالك أو مسؤول أو عضو. نستخدمها لتسجيل دخولك وعرض مساحة عمل شركتك.",
            "تسجّل خدمة الدخول كل عملية دخول، ومعها عنوان الإنترنت (IP) ونوع المتصفح.",
          ]],
        },
        {
          heading: "بيانات تطبيق موظف المبيعات",
          body: [[
            "ما يقوله الموظف أو يكتبه لريلود، لننفّذ طلبه. قد يحتوي أسماء عملاء ومبالغ ومواعيد.",
            "ما نقرؤه من Zoho لننفّذ الطلب: الصفقات والمهام، وعملة الشركة، وحسابات العملاء مع مدنها وهواتفها، وإعدادات الحقول، وتفاصيل المهمة عندما يفتحها الموظف، وملاحظات الصفقة عندما يفتحها في المساعد أو يسأل عنها أو يحفظ ملاحظة عليها. نقرأ ما تسمح به صلاحية الموظف نفسه في Zoho، وقد يشمل صفقات زملائه، ونعرض له صفقاته هو، ومعها آخر ملاحظة على الصفقة، وقد يكون كتبها زميل له.",
            "ما نكتبه في Zoho بعد تأكيده: ملاحظة، أو مهمة، أو إكمال مهمة من مهامه، أو مرحلة صفقة، أو صفقة جديدة مع حساب العميل.",
            "ربط Zoho: اسم شركتك ورقمها التعريفي في Zoho، ورقم المستخدم التعريفي، واسم صاحب حساب Zoho الذي رُبط وبريده فيه لنتأكد لمن الحساب، والصلاحيات الممنوحة، ومفاتيح الربط (مشفّرة).",
            "ما يراه مسؤول الشركة عند ربطها: عملتها ومراحل البيع فيها، وأسماء مستخدميها في Zoho وبريدهم ليختار فريقه منهم، وتظهر له هذه الأسماء كلما فتح صفحة فريقه. نقرؤها وقتها من Zoho ولا نحفظ القائمة، ونحفظ اسم من اختاره وبريده لنجهّز رابط دخوله.",
            "سجل العمليات: من جهّز التحديث ومن أكّده ومتى، ونوعه، ورقم السجل في Zoho، وأسماء الحقول، والنتيجة، وبصمة رقمية للمحتوى، وطول الملاحظة دون نصها. قد يظهر فيه اسم الصفقة واسم حساب العميل. نحتاجه لنعرف ما كُتب في Zoho، ولئلا يُكتب مرتين.",
            "استخدام الذكاء الاصطناعي: عدد الطلبات ومدتها وتكلفتها لكل موظف، دون محتواها، لضبط حد الاستخدام.",
            "السجلات التقنية: تسجّل شركة الاستضافة طلبات التطبيق كما في الموقع: الوقت، والصفحة، وقد يكون في عنوانها رقم شركتك التعريفي، والدولة.",
          ]],
        },
        {
          heading: "الصوت والذكاء الاصطناعي",
          body: [
            "يعمل الميكروفون عندما يضغط الموظف زر التسجيل، ويتوقف عندما ينهيه أو يخرج من الصفحة. قد يلتقط أصوات من حوله أثناء التسجيل.",
            "في الإملاء المباشر يُلتقط الصوت أثناء الكلام، وينتقل من جوال الموظف مباشرة إلى شركة ElevenLabs في الولايات المتحدة، فتحوّله إلى نص يظهر أمامه. ويصلها معه عنوان الإنترنت (IP) وبيانات المتصفح. لا نرسل لها اسم الموظف ولا بريده ولا قائمة صفقاته، لكن يصلها كل ما يقوله، ومنه أسماء العملاء. قد تحتفظ ElevenLabs بالصوت والنص، ولا نستطيع اليوم أن نذكر مدة محددة. وقد تستخدمهما لتحسين نماذجها، ما لم يُوقَف ذلك في حسابنا لديها.",
            "ولفهم الطلب يُرسل النص من خادمنا إلى شركة OpenAI في الولايات المتحدة، فتستخرج حقوله. وإذا لم يتوفر الإملاء المباشر، يصلها التسجيل أيضًا ليتحول إلى نص. لا نرسل معه اسم الموظف ولا بريده ولا قائمة صفقاته، لكنه يصل كما قاله أو كتبه. تقول OpenAI إنها لا تستخدم ما يصلها بهذه الطريقة لتدريب نماذجها ما لم يسمح صاحب الحساب بذلك، وإنها قد تستخدم محتوى بعض عملائها لتدريب أدوات كشف إساءة الاستخدام، وإنها قد تحتفظ بالنص وجوابه حتى 30 يومًا، أو أكثر إذا تطلّب ذلك النظام أو حماية خدماتها.",
            "لا نحفظ الصوت ولا نص الكلام ولا نص الملاحظات في قاعدة بياناتنا. ويبقى نص ما جُهّز أو أُكّد، ونسخة مما قُرئ من الصفقات والمهام وحسابات العملاء، في ذاكرة الخادم إلى أن يُعاد تشغيله. أما الملاحظة التي تُقرأ لعرضها فتُحذف من ذاكرته خلال دقيقة. وما يؤكده الموظف يُحفظ في Zoho الخاص بشركته.",
            "ريلود نفسها لا تدرّب نماذج ذكاء اصطناعي على هذه البيانات.",
          ],
        },
        {
          heading: "ما لا تفعله ريلود",
          body: [[
            "لا تسجّل المكالمات ولا الاجتماعات.",
            "لا تقرأ واتساب الموظف ولا بريده ولا جهات اتصاله ولا موقعه.",
            "لا تكتب شيئًا في Zoho قبل أن يراجعه الموظف ويؤكده.",
            "لا تحذف شيئًا من Zoho، ولا تطلب صلاحية الحذف.",
            "لا ترسل رسائل إلى عملاء شركتك من تطبيق الموظف.",
            "لا تتخذ قرارًا عن شخص بالذكاء الاصطناعي وحده: ما يقترحه يراجعه الموظف.",
          ]],
        },
        {
          heading: "من يعالج البيانات معنا",
          body: [[
            "Zoho: نظام الـCRM الخاص بشركتك. ولدى Zoho Mail صندوق بريد فريقنا، وتصله طلبات الديمو وما ترسله إلى info@reload.sa.",
            "Supabase: قاعدة بياناتنا، وفيها طلبات الديمو، وتسجيلات الشركات، وحسابات الشركات وموظفيها، وسجل العمليات، وربط Zoho.",
            "CranL: تشغيل الموقع وتطبيق الموظف.",
            "ElevenLabs وOpenAI: تحويل الصوت إلى نص، وفهم الطلب.",
            "Resend: إرسال تأكيد طلب الديمو ورابط تأكيد التسجيل إلى بريدك. تقول إنها تحتفظ ببيانات الرسائل 30 يومًا.",
            "واتساب (Meta): قد نرسل منه رابط الدخول إلى رقم الجوال المكتوب في التسجيل، ومعه اسمك واسم شركتك وبريدك.",
          ]],
        },
        {
          heading: "رقم واتساب من خدمة سابقة",
          body: [
            "لريلود رقم واتساب من خدمة سابقة، ولا علاقة له بتطبيق موظف المبيعات. إذا راسلته، نستقبل ونحفظ رقم جوالك، واسمك في واتساب، ورسائلك، وما ترسله من صور. وإذا طلبت منه خدمة على مشترياتك، نحفظ أيضًا بيانات الطلب التي تصلنا ممن اشتريت منه: اسمك وبريدك والمنتجات وأسعارها، وقد نرسل رمز تحقق إلى بريدك عبر Resend. تمر الرسائل عبر Meta، وقد تُعالج بعض النصوص والصور لدى Ollama، وهي خدمة ذكاء اصطناعي. لطلب حذف بياناتك راسلنا على info@reload.sa.",
          ],
        },
        {
          heading: "أين تُعالج البيانات",
          body: [[
            "سجلات الـCRM نفسها تبقى في Zoho الخاص بشركتك، في مركز البيانات الذي يحفظ فيه Zoho حساب شركتك، داخل المملكة العربية السعودية أو خارجها.",
            "داخل المملكة: خادم الموقع وخادم تطبيق الموظف في الرياض.",
            "خارج المملكة: قاعدة بيانات طلبات الديمو، والحسابات التي أُنشئت من الموقع سابقًا، ورقم واتساب السابق، في سنغافورة. وصندوق بريد فريقنا في مركز بيانات Zoho في الولايات المتحدة (zoho.com). وقاعدة بيانات تطبيق الموظف، وهو اليوم في مرحلة تجريبية، في إيرلندا، وفيها تسجيلات الشركات وحساباتها وسجل العمليات، وقد يظهر فيه اسم الصفقة واسم حساب العميل.",
            "وخارج المملكة أيضًا ElevenLabs وOpenAI: تقول ElevenLabs إنها تخزّن البيانات في الولايات المتحدة، وقد تعالجها فيها أو في الاتحاد الأوروبي أو سنغافورة. وتعالجها OpenAI في الولايات المتحدة ودول أخرى.",
            "وقد يُعالج خارج المملكة كذلك عنوان بريدك لدى Resend عند إرسال التأكيد أو رابط الدخول، ورسالة رابط الدخول على واتساب لدى Meta، وبيانات رقم واتساب السابق لدى Meta وOllama وResend. تقول Resend إنها تخزّن بيانات حساباتها في الولايات المتحدة، وتقول Ollama إنها قد تنقل البيانات إليها.",
          ]],
        },
        {
          heading: "ملفات الارتباط والقياس والإعلان",
          body: [
            [
              "لا توجد في www.reload.sa أدوات إعلان ولا أدوات قياس من شركات أخرى. نعرف أعداد الزيارات من سجلات الاستضافة المذكورة أعلاه. ويحفظ الموقع في متصفحك لغته لمدة سنة، وتفضيلات العرض.",
              "تحمّل الصفحة الرئيسية خطوطًا وملفات برمجية من Google وCloudflare وunpkg، فيصلها عنوان الإنترنت (IP) الخاص بك.",
              "مساحة العمل وتطبيق الموظف: جلسة الدخول، لمدة تصل إلى 400 يوم أو إلى أن تسجّل خروجك، والشركة التي اختارها الموظف لمدة 30 يومًا.",
              "في عنوان التطبيق (app.reload.sa) لا تُحمَّل أدوات إعلان ولا أدوات قياس من شركات أخرى في صفحة الدخول ولا في نموذج التسجيل ولا في مساحة العمل ولا في تطبيق الموظف.",
            ],
            "تستطيع حذف ملفات الارتباط أو منعها من إعدادات متصفحك. منع جلسة الدخول يوقف تسجيل الدخول.",
          ],
        },
        {
          heading: "مدة الحفظ",
          body: [
            "نحتفظ بطلبات الديمو وتسجيلات الشركات وبيانات الحسابات وسجل العمليات وسجل استخدام الذكاء الاصطناعي لتشغيل الخدمة والرجوع إلى ما تم. لم نعتمد بعد مددًا محددة لكل نوع، وسنكتبها هنا في النسخة النهائية.",
            "عند فصل الربط مع Zoho نحذف مفاتيحه. ويبقى لدينا اسم شركتك ورقمها التعريفي في Zoho، ورقم المستخدم التعريفي، والصلاحيات، وتواريخ الربط.",
          ],
        },
        {
          heading: "الحماية",
          body: [
            "بيانات كل شركة معزولة عن غيرها في قاعدة البيانات، ومفاتيح ربط Zoho مشفّرة، والاتصال مشفّر، وكل كتابة في Zoho تحتاج تأكيد الموظف نفسه.",
            "يرى فريق ريلود طلبات الديمو وتسجيلات الشركات، واسم الشركة وأعضاءها ليخدمها، ولا تعرض شاشاته صفقاتها ولا ملاحظاتها. أما من يشغّل الخدمة تقنيًا فيستطيع الوصول إلى الخوادم وقاعدة البيانات وربط Zoho.",
            "لا توجد خدمة آمنة تمامًا. إذا وقع ما يمس بياناتك، نبلغك ونبلغ الجهة المختصة كما يوجب نظام حماية البيانات الشخصية.",
          ],
        },
        {
          heading: "حقوقك",
          body: [
            "لك أن تعرف كيف نستخدم بياناتك، وأن تطّلع عليها وتطلب نسخة منها، وأن تطلب تصحيحها أو إتلافها، وأن تسحب موافقتك. أرسل طلبك إلى info@reload.sa. تحدد اللائحة التنفيذية للنظام 30 يومًا للرد، ويجوز تمديدها 30 يومًا أخرى إذا أبلغناك مسبقًا بالسبب. وقد نطلب ما يثبت هويتك.",
            "إذا كنت عميلًا لشركة تستخدم ريلود، فابدأ بها: هي المسؤولة عن بياناتك، ونحن نساعدها في الرد عليك.",
            "ولك أن تشتكي إلى الهيئة السعودية للبيانات والذكاء الاصطناعي (سدايا) عبر منصة حوكمة البيانات الوطنية، خلال 90 يومًا من علمك بالمشكلة.",
          ],
        },
        {
          heading: "تغيير هذه السياسة",
          body: ["قد تتغيّر هذه السياسة مع تطور المنتج، ونكتب هنا تاريخ آخر تحديث."],
        },
      ],
    },
    en: {
      title: "Privacy policy",
      intro: "What data Reload handles, why, where it goes, and who processes it with us. www.reload.sa is our website, where companies request a demo. The product is a mobile app for sales reps (the sales assistant) that works on top of their company's CRM, starting with Zoho CRM. Reload's team sets it up for each company.",
      sections: [
        {
          heading: "Who is responsible for your data",
          body: [
            "When you visit our site, request a demo or register your company, Reload decides how your data is used, and this page says how.",
            "If you are a sales rep, your company asks for you to be added to Reload. We process what you say and type, and the log of your updates, to provide the service to it. Start with your company for any request about your data, and we help it answer you.",
            "The data about your company's clients in the CRM, such as deals and client accounts, belongs to your company. We process it on the company's behalf, to do what the sales rep asks.",
          ],
        },
        {
          heading: "The website and demo requests",
          body: [[
            "The “Request a demo” form: name, work email, job title, company, mobile number, the CRM your company uses, the language of the page, and whether you came by an event's code. We send it to our team's mailbox and keep a copy in our list of requests, so that the team can contact you and arrange the demo. We may send you an email confirming that the request arrived. The name, email, job title, company and mobile number are required: without them the request cannot be sent.",
            "A request makes no account and activates nothing. If your company decides to use Reload, our team sets up its access together with it.",
            "Technical logs: the hosting company records the time, page and country of each visit, and counts visitors by IP address, to run and protect the site.",
          ]],
        },
        {
          heading: "The accounts of a company and its employees",
          body: [[
            "The “Register your company” form at the app's address (app.reload.sa): the company's name, the size of its sales team, your name, mobile number and work email, all of them required, and the language of the page. It also asks which CRM you use: that answer is not sent to us, and only a company with Zoho CRM can register. We keep the registration and send your email address a link that confirms it is yours. Once you open it and choose a password, the company's account and yours are made. Our team sees the registration and may contact you about it, also on WhatsApp, or send you the sign-in link there if the email does not reach you. If you do not confirm your address, the registration is deleted after about a week, when a new registration comes in. What you typed stays in your browser's tab until you close it, and we use your IP address to limit repeated sending, without storing it with the registration.",
            "Nobody makes an account on the website, and a registration alone makes none. The account of a company and of the person in charge there is made when they confirm their email with the link, or Reload's team sets it up, and the company or our team sends a sign-in link to each employee it chooses.",
            "The account: your email, your company's name, your own name if we have it, your password, and your role in the workspace: owner, admin or member. We use it to sign you in and to show your company's workspace.",
            "The sign-in service records each sign-in, with the IP address and the browser.",
          ]],
        },
        {
          heading: "Data in the sales rep's app",
          body: [[
            "What the rep says or types to Reload, to do what they ask. It may contain clients' names, amounts and dates.",
            "What we read from Zoho to do it: deals and tasks, the company's currency, client accounts with their city and phone number, field settings, the details of a task when the rep opens it, and the notes of a deal when the rep opens it in the assistant, asks about it or saves a note on it. We read what the rep's own Zoho permissions allow, which can include colleagues' deals, and show the rep their own, with the latest note on the deal, which a colleague may have written.",
            "What we write to Zoho once the rep confirms: a note, a task, that one of their tasks is completed, a deal's stage, or a new deal with its client account.",
            "The Zoho connection: your company's name and ID in Zoho, the user's ID, the name and email in Zoho of the login that was used, to make sure whose it is, the permissions granted, and the connection keys (encrypted).",
            "What the person in charge sees when they connect the company: its currency and sales stages, and the names and emails of its users in Zoho, to choose the team from them. Those also show whenever they open the team page. We read them from Zoho at that moment and do not keep the list. We keep the name and email of whoever is chosen, to prepare their sign-in link.",
            "The activity log: who prepared an update, who confirmed it and when, its kind, the record's ID in Zoho, the names of the fields, the result, a fingerprint of the content, and the length of a note without its text. A deal's name and its client account's name can appear in it. We need it to know what was written to Zoho and to avoid writing it twice.",
            "Use of AI: the number, length and cost of each rep's requests, without their content, to keep use within a limit.",
            "Technical logs: the hosting company records the app's requests as it does the site's: the time, the page, whose address can contain your company's ID, and the country.",
          ]],
        },
        {
          heading: "Voice and AI",
          body: [
            "The microphone is on from the moment the rep taps the record button until they stop or leave the page. While it is on, it can pick up people nearby.",
            "In live dictation the voice is captured while the rep speaks and goes straight from their phone to ElevenLabs, a company in the United States, which turns it into text in front of them. ElevenLabs also receives the phone's IP address and data about the browser. We do not send it the rep's name, email or list of deals, but it receives everything that is said, including clients' names. ElevenLabs may keep the sound and the text, and we cannot give a fixed period for that today. It may also use them to improve its models, unless that is switched off in our account there.",
            "To understand the request, the text goes from our server to OpenAI, a company in the United States, which picks out its fields. When live dictation is not available, the recording goes there too, to be turned into text. We do not send the rep's name, email or list of deals with it, but it arrives as it was said or typed. OpenAI states that it does not use what it receives this way to train its models unless the account holder allows it, that it may use the content of some of its customers to train the tools that detect misuse, and that it may keep the text and its answer for up to 30 days, or longer where the law or the protection of its services requires it.",
            "We do not keep the sound, the words or the text of notes in our database. The text of what was prepared or confirmed, and a copy of the deals, tasks and client accounts that were read, stay in the server's memory until it restarts. A note that is read to be shown is dropped from its memory within a minute. What the rep confirms is saved in their company's Zoho.",
            "Reload itself does not train AI models on this data.",
          ],
        },
        {
          heading: "What Reload does not do",
          body: [[
            "It does not record calls or meetings.",
            "It does not read the rep's WhatsApp, email, contacts or location.",
            "It writes nothing to Zoho before the rep has checked and confirmed it.",
            "It deletes nothing in Zoho, and does not ask for permission to delete.",
            "It does not send messages to your company's clients from the rep's app.",
            "It makes no decision about a person by AI alone: the rep checks what it suggests.",
          ]],
        },
        {
          heading: "Who processes data with us",
          body: [[
            "Zoho: your company's CRM. Our team's mailbox, which receives demo requests and what you write to info@reload.sa, is at Zoho Mail.",
            "Supabase: our database, with the demo requests, the registrations of companies, the accounts of companies and their employees, the activity log and the Zoho connection.",
            "CranL: runs the site and the rep's app.",
            "ElevenLabs and OpenAI: turn speech into text and understand the request.",
            "Resend: sends the confirmation of a demo request, and the link that confirms a registration, to your email. It states that it keeps email data for 30 days.",
            "WhatsApp (Meta): we may use it to send the sign-in link to the mobile number written in the registration, with your name, your company's name and your email.",
          ]],
        },
        {
          heading: "The WhatsApp number of an earlier service",
          body: [
            "Reload has a WhatsApp number from an earlier service, which has nothing to do with the sales rep's app. If you write to it, we receive and keep your mobile number, your WhatsApp name, your messages, and any photos you send. If you ask it about something you bought, we also keep the order details that reach us from the seller: your name, email, the items and their prices, and may send a code to your email through Resend. Messages pass through Meta, and some text and photos may be processed by Ollama, an AI service. To ask for your data to be deleted, write to info@reload.sa.",
          ],
        },
        {
          heading: "Where data is processed",
          body: [[
            "The CRM records themselves stay in your company's Zoho, in the data centre where Zoho keeps your company's account, inside or outside Saudi Arabia.",
            "Inside Saudi Arabia: the site's server and the server of the rep's app, in Riyadh.",
            "Outside Saudi Arabia: the database of demo requests, of the accounts made on the website earlier and of the earlier WhatsApp number, in Singapore; our team's mailbox, in Zoho's data centre in the United States (zoho.com); and the database of the rep's app, which is in a trial phase today, in Ireland. That one holds the registrations and the accounts of companies, and the activity log, in which a deal's name and its client account's name can appear.",
            "Also outside Saudi Arabia: ElevenLabs states that it stores data in the United States and may process it there, in the European Union or in Singapore. OpenAI processes data in the United States and in other countries.",
            "Your email address may also be processed outside Saudi Arabia, by Resend, when it sends the confirmation or the sign-in link. The same goes for the WhatsApp message with your sign-in link, with Meta, and for the data of the earlier WhatsApp number, with Meta, Ollama and Resend. Resend states that it stores its accounts' data in the United States, and Ollama that it may transfer data there.",
          ]],
        },
        {
          heading: "Cookies, measurement and advertising",
          body: [
            [
              "There are no advertising tools and no measurement tools of other companies on www.reload.sa. We know the number of visits from the hosting company's logs, described above. The site keeps its language in your browser for one year, and your display preferences.",
              "The homepage loads fonts and page scripts from Google, Cloudflare and unpkg, which receive your IP address.",
              "The workspace and the rep's app: the sign-in session, for up to 400 days or until you sign out, and the company the rep chose, for 30 days.",
              "At the app's address (app.reload.sa), no advertising tools and no measurement tools of other companies are loaded on the sign-in page, in the registration form, in the workspace or in the rep's app.",
            ],
            "You can delete or block cookies in your browser's settings. Blocking the sign-in session stops sign-in.",
          ],
        },
        {
          heading: "How long we keep data",
          body: [
            "We keep demo requests, registrations, account data, the activity log and the log of AI use in order to run the service and look back at what was done. We have not set a period for each kind yet, and will write it here in the final version.",
            "When Zoho is disconnected we delete the connection keys. Your company's name and ID in Zoho, the user's ID, the permissions and the dates of the connection stay with us.",
          ],
        },
        {
          heading: "Security",
          body: [
            "Each company's data is separated from the others in the database, the Zoho connection keys are encrypted, connections are encrypted, and every write to Zoho needs the rep's own confirmation.",
            "Reload's team can see demo requests and registrations, and a company's name and members in order to serve it. Its screens do not show the company's deals or notes. Those who run the service technically can reach the servers, the database and the Zoho connection.",
            "No service is completely safe. If something happens that affects your data, we tell you and the competent authority as the Personal Data Protection Law requires.",
          ],
        },
        {
          heading: "Your rights",
          body: [
            "You can ask how we use your data, ask to see it and to get a copy of it, ask us to correct or destroy it, and withdraw your consent. Send your request to info@reload.sa. The implementing regulation of the law sets 30 days for an answer, which can be extended by up to 30 more if we tell you beforehand and say why. We may ask you to show who you are.",
            "If you are a client of a company that uses Reload, start with that company: it is responsible for your data, and we help it answer you.",
            "You can also complain to the Saudi Data and AI Authority (SDAIA), on the National Data Governance Platform, within 90 days of learning about the problem.",
          ],
        },
        {
          heading: "Changes to this policy",
          body: ["This policy may change as the product develops, and we write the date of the last update here."],
        },
      ],
    },
  },

  terms: {
    ar: {
      title: "شروط الاستخدام",
      intro: "الشروط بين ريلود والشركات التي تستخدمها وموظفيها.",
      sections: [
        {
          heading: "ما تقدّمه ريلود",
          body: [
            "www.reload.sa موقع تعريفي. طلب الديمو منه لا ينشئ حسابًا ولا يفعّل المنتج.",
            "ريلود تطبيق يفتح من متصفح الجوال. يحوّل جملة يقولها موظف المبيعات أو يكتبها إلى تحديث في الـCRM الخاص بشركته، بعد أن يراجعه ويؤكده. نبدأ بـZoho CRM.",
            "ريلود ليست نظام CRM ولا بديلًا عنه. يبقى Zoho هو المرجع لسجلات شركتك.",
            "ما نكتب بجانبه «قريبًا» في الموقع غير متوفر اليوم.",
          ],
        },
        {
          heading: "دخول الشركة وموظفيها",
          body: [
            "لا تُنشأ الحسابات من الموقع، وتسجيل الشركة في عنوان التطبيق ليس حسابًا إلى أن يؤكد مسؤولها بريده من الرابط الذي نرسله، فيُنشأ عندها حساب الشركة وحسابه. وقد يجهّزهما فريق ريلود بنفسه. وتُجهَّز حسابات الموظفين بطلب من الشركة.",
            "تحدد الشركة من يكون مالك حسابها، وتؤكد أنها فوّضته بذلك.",
            "رابط الدخول الذي يصلك وكلمة المرور لك وحدك. لا تشاركهما مع أحد، وأبلغنا إذا دخل غيرك إلى حسابك.",
          ],
        },
        {
          heading: "ربط Zoho",
          body: [
            "نربط حساب شركتك في Zoho معك، ثم يربط كل موظف حسابه هو. تعمل ريلود بصلاحيات الموظف في Zoho، ولا تتجاوزها.",
            "تستطيع الشركة أو الموظف فصل الربط في أي وقت، بمراسلتنا على info@reload.sa، أو من صفحة ربط الـCRM إذا ظهر فيها زر «فصل الربط».",
          ],
        },
        {
          heading: "راجع قبل التأكيد",
          body: [
            "تستخدم ريلود الذكاء الاصطناعي لفهم الكلام، وقد تخطئ. راجع الحقول قبل أن تؤكد، فما تؤكده يُكتب في Zoho.",
            "ريلود لا تحذف من Zoho، ولا تستطيع إلغاء تحديث بعد كتابته. تصحيح الخطأ بعد التأكيد يكون في Zoho نفسه.",
            "إذا قالت ريلود إن النتيجة غير معروفة، فراجع Zoho قبل أن تعيد المحاولة، حتى لا يتكرر السجل.",
          ],
        },
        {
          heading: "مسؤولية شركتك",
          body: [[
            "أن يكون لها الحق في استخدام بيانات عملائها ومعالجتها عبر ريلود.",
            "أن تخبر موظفيها قبل استخدام ريلود بأن صوتهم ونصوصهم تُعالج لدى ElevenLabs وOpenAI كما في سياسة الخصوصية.",
            "أن تضبط صلاحيات كل موظف في Zoho، وتبلغنا عندما يترك أحد موظفيها العمل.",
          ]],
        },
        {
          heading: "الاستخدام المقبول",
          body: [[
            "لا تسجّل كلام غيرك دون علمه.",
            "لا تُدخل بيانات لا يحق لك استخدامها.",
            "لا تحاول الوصول إلى بيانات شركة أخرى، ولا تختبر أمان الخدمة دون إذن مكتوب.",
          ]],
        },
        {
          heading: "خدمات الآخرين",
          body: ["تعتمد ريلود على خدمات شركات أخرى، منها Zoho وOpenAI وElevenLabs، ولها شروطها. إذا توقفت إحداها، فقد يتوقف جزء من ريلود أو كلها."],
        },
        {
          heading: "توفر الخدمة",
          body: ["نسعى إلى إبقاء الخدمة متاحة، ولا نضمن أن تعمل دون انقطاع."],
        },
        {
          heading: "الأسعار",
          body: ["السعر حسب الطلب، ونتفق عليه مع كل شركة."],
        },
        {
          heading: "ملكية البيانات",
          body: ["بيانات شركتك تبقى لها، وبرنامج ريلود واسمها يبقيان لريلود. لا تنقل هذه الشروط ملكية أي منهما."],
        },
        {
          heading: "إيقاف الاستخدام",
          body: [
            "إذا أرادت الشركة التوقف، تفصل الربط مع Zoho وتراسلنا لإغلاق حسابها، ويسري ما اتفقنا عليه معها. ما كُتب في Zoho يبقى فيه.",
            "ويحق لريلود إيقاف أي حساب يخالف هذه الشروط، بعد إبلاغ صاحبه متى أمكن.",
          ],
        },
        {
          heading: "تغيير هذه الشروط",
          body: ["قد نحدّث هذه الشروط مع تطور المنتج، ونكتب هنا تاريخ آخر تحديث."],
        },
      ],
    },
    en: {
      title: "Terms of use",
      intro: "The terms between Reload and the companies that use it, and their employees.",
      sections: [
        {
          heading: "What Reload provides",
          body: [
            "www.reload.sa is a website about Reload. A demo request made there makes no account and does not activate the product.",
            "Reload is an app that opens in the phone's browser. It turns a sentence that a sales rep says or types into an update in their company's CRM, after the rep has checked and confirmed it. It starts with Zoho CRM.",
            "Reload is not a CRM and does not replace one. Zoho remains the source of truth for your company's records.",
            "What the site marks as “coming soon” is not available today.",
          ],
        },
        {
          heading: "Access for a company and its employees",
          body: [
            "Nobody makes an account on the website, and registering a company at the app's address is no account until the person in charge confirms their email with the link that we send: the company's account and theirs are made then. Reload's team may also set them up itself. Employees' accounts are set up when the company asks.",
            "The company says who the owner of its account is, and confirms that it has authorised them.",
            "The sign-in link that you receive and your password are for you alone. Do not share them, and tell us if somebody else gets into your account.",
          ],
        },
        {
          heading: "Connecting Zoho",
          body: [
            "We connect your company's Zoho account together with you, and then each employee connects their own. Reload works with the employee's permissions in Zoho and does not go beyond them.",
            "The company or the employee can end the connection at any time, by writing to info@reload.sa or, where it is shown, with the Disconnect button on the CRM connection page.",
          ],
        },
        {
          heading: "Check before you confirm",
          body: [
            "Reload uses AI to understand what is said, and it can be wrong. Check the fields before you confirm: what you confirm is written to Zoho.",
            "Reload does not delete from Zoho and cannot undo an update once it is written. A mistake that was confirmed is corrected in Zoho itself.",
            "If Reload says that a result is unknown, look in Zoho before you try again, so that a record is not created twice.",
          ],
        },
        {
          heading: "What your company is responsible for",
          body: [[
            "Having the right to use its clients' data and to process it through Reload.",
            "Telling its employees, before they use Reload, that their voice and text are processed by ElevenLabs and OpenAI as the privacy policy describes.",
            "Setting each employee's permissions in Zoho, and telling us when an employee leaves.",
          ]],
        },
        {
          heading: "Acceptable use",
          body: [[
            "Do not record other people without their knowledge.",
            "Do not enter data that you have no right to use.",
            "Do not try to reach another company's data, and do not test the security of the service without written permission.",
          ]],
        },
        {
          heading: "Other companies' services",
          body: ["Reload relies on services of other companies, among them Zoho, OpenAI and ElevenLabs, which have their own terms. If one of them stops, part or all of Reload can stop too."],
        },
        {
          heading: "Availability",
          body: ["We aim to keep the service available. We do not guarantee that it runs without interruption."],
        },
        {
          heading: "Prices",
          body: ["Pricing is on request and agreed with each company."],
        },
        {
          heading: "Ownership",
          body: ["Your company's data remains your company's, and Reload's software and name remain Reload's. These terms transfer neither."],
        },
        {
          heading: "Ending your use of Reload",
          body: [
            "A company that wants to stop disconnects Zoho and writes to us to close its account, and what we agreed with it applies. What was written to Zoho stays there.",
            "Reload can suspend an account that breaks these terms, after telling its owner where possible.",
          ],
        },
        {
          heading: "Changes to these terms",
          body: ["We may update these terms as the product develops, and we write the date of the last update here."],
        },
      ],
    },
  },
};
