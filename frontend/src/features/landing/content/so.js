// The privacy and terms pages, in Somali. {appName} becomes the name of the service.
// These are promises to schools: change them only when the system changes, keep
// en.js the same, and have someone who knows the law read them first.
const updated = "Markii ugu dambaysay la beddelay: 27/12/2026";

export default {
  privacy: {
    title: "Asturnaanta xogta",
    subtitle: "Xogta aan kaydinno, sababta, halka ay taallo iyo inta aan haynno.",
    updated,
    sections: [
      {
        heading: "Annaga iyo dugsiga",
        paragraphs: [
          "{appName} waa nidaam ay dugsiyadu ku maamulaan ardayda, waalidiinta, shaqaalaha, lacagta, xaadiriska iyo dhibcaha.",
          "Dugsiga ayaa go'aansada xogta la geliyo iyo cidda akoon la siiyo, waana mas'uul ka ah. {appName} xogtaas wuxuu u kaydiyaa, una isticmaalaa, dugsigaas oo keliya.",
          "Waxaan raacnaa Xeerka Ilaalinta Xogta Shakhsiga ee Itoobiya (Proclamation No. 1321/2024).",
        ],
      },
      {
        heading: "Xogta aan kaydinno",
        items: [
          "Ardayga: magaca, lab ama dheddig, taariikhda dhalashada, maalinta uu dugsiga galay, fasalka, sawirka haddii dugsigu geliyo, xaadiriska, dhibcaha, biilasha iyo lacag-bixinta.",
          "Waalidka: magaca, telefoonka iyo xidhiidhka uu ardayga la leeyahay.",
          "Qof kasta oo akoon leh: magaca, username-ka, telefoonka, email-ka haddii la geliyo, doorka iyo sawirka. Password-ka laftiisa ma kaydinno: waxaan kaydinnaa qaab aan dib loogu celin karin.",
          "Diiwaanka dhaqdhaqaaqa: cidda wax beddeshay, waxa la beddelay iyo goorta, iyo IP-ga iyo browser-ka laga sameeyay. Soo-galka sidoo kale: goorta, IP-ga iyo browser-ka.",
          "Fariimaha: marka WhatsApp laga diro {appName}, waxaan kaydinnaa cidda loo diray (magaca iyo telefoonka), nooca fariinta iyo goorta. Fariinta laftigeeda telefoonka qofka ayaa WhatsApp ku dira.",
          "Browser-kaaga: faylal yaryar (cookies). Mid wuxuu kuu hayaa soo-galkaaga, 7 maalmood. Mid kale wuxuu 180 maalmood aqoonsadaa browser aad hore u isticmaashay, si qof kale oo password qiyaasaya uusan albaabka kaaga xidhin. Inta kale waa doorashadaada, sida luqadda iyo midabada. Waxba halkaas kuma jira oo lagugu daba-galo.",
          "Diiwaanka farsamada ee server-ka: bogga la furay, goorta, natiijada iyo IP-ga. Password-ka iyo waxa foomamka lagu qoro kuma jiraan.",
        ],
      },
      {
        heading: "Sababta aan u isticmaalno",
        paragraphs: [
          "Xogta waxaan u isticmaalnaa oo keliya shaqada dugsiga: biilasha iyo rasiidhada, xaadiriska, dhibcaha iyo warqadaha natiijada, fariimaha waalidka, warbixinnada iyo ilaalinta akoonnada.",
          "Xogta ma iibinno, xayeysiis looma isticmaalo, cid kalena ma siinno, marka laga reebo haddii sharcigu nagu waajibiyo.",
        ],
      },
      {
        heading: "Cidda arki karta",
        items: [
          "Dugsi kastaa wuxuu arkaa xogtiisa oo keliya. Dugsi kale ma arki karo.",
          "Dugsiga gudihiisa, qof kastaa wuxuu arkaa oo keliya waxa doorkiisu u oggol yahay.",
          "Waalidka iyo ardayga akoon leh waxay arkaan xogtooda iyo tan carruurtooda oo keliya.",
          "Kooxda {appName} waxay dugsi galaan oo keliya si ay u caawiyaan ama cillad u xalliyaan. Mar kasta oo la galo waxaa lagu qoraa diiwaanka dhaqdhaqaaqa ee dugsiga, dugsiguna wuu arki karaa.",
        ],
      },
      {
        heading: "Halka xogta lagu kaydiyo",
        items: [
          "Xogta iyo sawirrada waxay ku jiraan server ku yaal Itoobiya.",
          "Habeen kasta nuqul (backup) ayaa la sameeyaa. Waa la siraa (AES-256) ka hor inta uusan server-ka ka bixin, kadibna waxaa lagu kaydiyaa Cloudflare R2, oo laga yaabo inuu Itoobiya dibaddeeda yaallo. Furaha lagu furo annaga oo keliya ayaa haysta. Cloudflare ma akhrin karto.",
          "Digniinaha cilladaha iyo hubinta in boggu shaqaynayo xog shakhsi ah kuma jirto.",
        ],
      },
      {
        heading: "Inta aan haynno",
        items: [
          "Xogta dugsiga waxaan haynaa inta dugsigu {appName} isticmaalayo. Ardayga dugsiga ka baxa ama qalinjabiya waa la calaamadeeyaa, lamana tirtiro, si rasiidhadiisa iyo natiijooyinkiisu u jiraan.",
          "Nuqullada habeenka: 30 maalmood, kadibna iskood ayay u tirtirmaan.",
          "Diiwaanka farsamada ee server-ka: ugu badnaan 30 maalmood.",
          "Marka dugsigu joojiyo {appName}, xogtiisa oo dhan Excel ayaan ku siinnaa. Kadib, marka uu si qoran u codsado, server-ka ayaan ka tirtirnaa. Nuqullada habeenka 30 maalmood gudahood ayay ka baxaan.",
        ],
      },
      {
        heading: "Sida aan u ilaalinno",
        items: [
          "Xidhiidhka browser-ka iyo server-ka waa sir (HTTPS).",
          "Kooxda {appName} waxay ku soo gashaa password iyo koodh telefoonka ku yaal.",
          "Linkiga sawirka saacad gudaheed ayuu ku joogsadaa.",
          "Password-ka haddii 5 jeer la khaldo, soo-galku 15 daqiiqo ayuu xidhmayaa. Password-ka dugsigu bixiyo waa in marka ugu horreysa la beddelo.",
          "Doorka ayaa go'aamiya waxa qof kastaa arki karo iyo waxa uu samayn karo. Isbeddelada muhiimka ah waa la diiwaangeliyaa.",
          "Nuqullada waa sir. Bil kasta waxaa la tijaabiyaa in dib loo soo celin karo.",
        ],
      },
      {
        heading: "Carruurta",
        paragraphs: [
          "Ardayda badankood waa carruur. Xogtooda dugsiga ayaa geliya, isagoo ka helay waalidka marka ardayga la diiwaangelinayo. Dugsigu waalidka ha u sheego xogta la kaydinayo iyo sababta. Xogta carruurta waxaa loo isticmaalaa oo keliya shaqada dugsiga.",
        ],
      },
      {
        heading: "Xuquuqdaada",
        paragraphs: [
          "Waalid, arday ama shaqaale kastaa wuxuu codsan karaa inuu arko xogtiisa, in la saxo ama in la tirtiro. Codsiga u dir dugsiga, maxaa yeelay dugsiga ayaa go'aamiya xogtiisa. Annaguna dugsiga ayaan ka caawinnaa.",
          "Xogta qaar, sida rasiidhada lacagta, waxaa laga yaabaa in dugsigu u baahdo inuu hayo, xitaa haddii la codsado in la tirtiro.",
        ],
      },
      {
        heading: "Haddii xogtu khatar gasho",
        paragraphs: [
          "Haddii xogta cid aan loo oggolayn gaadho ama ay lunto, isla markiiba dugsiga ayaan u sheegaynaa, waxaana samaynaynaa waxa sharcigu dalbado, oo ay ku jirto u sheegidda Hay'adda Isgaadhsiinta Itoobiya (Ethiopian Communications Authority).",
        ],
      },
      {
        heading: "Isbeddelka boggan",
        paragraphs: [
          "Haddii boggan wax muhiim ah laga beddelo, dugsiyada ayaan u sheegaynaa ka hor inta uusan dhaqan gelin. Taariikhda sare ayaa sheegaysa markii ugu dambaysay.",
        ],
      },
      {
        heading: "Nala soo xidhiidh",
        paragraphs: ["Su'aal ama codsi ku saabsan xogtaada? Nagala soo xidhiidh:"],
        contact: true,
      },
    ],
  },

  terms: {
    title: "Shuruudaha isticmaalka",
    subtitle: "Xeerarka {appName} lagu isticmaalo.",
    updated,
    sections: [
      {
        heading: "Heshiiska",
        paragraphs: [
          "Shuruudahan waa heshiiska u dhexeeya {appName} iyo dugsiga isticmaala. Qof kasta oo dugsiga akoon ka haysta, marka uu {appName} isticmaalo, wuu oggol yahay shuruudahan.",
          "Haddii dugsigu heshiis qoran nala leeyahay, meesha ay ku kala duwan yihiin heshiiskaas ayaa la raacayaa.",
        ],
      },
      {
        heading: "Adeegga",
        paragraphs: [
          "{appName} wuxuu dugsiga u qabtaa diiwaanka ardayda, waalidiinta iyo shaqaalaha, biilasha iyo rasiidhada, xaadiriska, dhibcaha, warqadaha natiijada, fariimaha iyo warbixinnada.",
          "Waxaan isku dayaynaa in adeeggu shaqeeyo maalin iyo habeen. Dayactirka la qorsheeyay waxaa la sameeyaa xilli aan dugsi socon, waana la sii sheegaa. Ma ballan qaadi karno inuusan marna istaagin: internet-ka ama korontada ayaa go'i karta.",
        ],
      },
      {
        heading: "Waajibaadka dugsiga",
        items: [
          "Xog sax ah geli. {appName} u isticmaal oo keliya maamulka dugsiga, si sharci ah.",
          "Waalidiinta u sheeg xogta ardayda ee la kaydinayo iyo sababta.",
          "Go'aanso cidda akoon la siinayo iyo doorkeeda. Shaqaalaha dugsiga ka taga, akoonkooda isla markiiba xidh.",
          "Hubi lacagta, dhibcaha iyo warqadaha natiijada ka hor inta aan la daabicin ama waalidka la siin.",
        ],
      },
      {
        heading: "Akoonkaaga",
        items: [
          "Password-kaaga cidna ha siin, akoonkaagana qof kale yuusan isticmaalin.",
          "Password-ka uu dugsigu ku siiyay marka ugu horreysa beddel.",
          "Haddii aad u malaynayso in qof kale akoonkaaga galay, isla markiiba u sheeg maamulaha dugsiga.",
          "Waxa akoonkaaga lagu sameeyo adiga ayaa mas'uul ka ah, waana la diiwaangeliyaa.",
        ],
      },
      {
        heading: "Waxa aan la oggolayn",
        items: [
          "Inaad isku daydo inaad aragto xogta dugsi kale, ama waxa doorkaagu kuu oggolayn.",
          "Inaad weerarto, jebiso ama culays saarto {appName}, ama aad barnaamij ku soo guruuriso xogta.",
          "Fariimo ama ogeysiisyo been ah, cay ah ama sharci-darro ah.",
        ],
      },
      {
        heading: "Xogta dugsiga",
        paragraphs: [
          "Xogta dugsigu dugsiga ayay leedahay. Waxaan u isticmaalnaa oo keliya sida bogga Asturnaanta xogta sheegayo.",
          "Maamulaha dugsigu wakhti kasta wuu soo dejisan karaa xogta oo Excel ah: Dejinta → Soo deji xogta.",
        ],
        link: { to: "/privacy", label: "Asturnaanta xogta" },
      },
      {
        heading: "Lacagta",
        paragraphs: [
          "Qiimaha iyo habka lacag-bixinta dugsiga ayaan kala heshiinnaa. Haddii lacagtu waqtigeeda bixin, ogeysiis kadib, akoonka dugsiga waan hakin karnaa. Hakintu xogta ma tirtirto, marka lacagta la bixiyana dib ayaa loo furaa.",
        ],
      },
      {
        heading: "Joojinta",
        paragraphs: [
          "Dugsigu wakhti kasta wuu joojin karaa {appName}. Xogtiisa ayaan siinaynaa, kadibna waxaan u tirtiraynaa sida bogga Asturnaanta xogta sheegayo.",
          "Akoon ama dugsi jebiya shuruudahan, ama xogta dadka kale khatar geliya, waan hakin karnaa. Inta badan horay ayaan u sheegaynaa.",
        ],
      },
      {
        heading: "Xadka mas'uuliyadda",
        paragraphs: [
          "Waxaan ku dadaalnaa in {appName} sax yahay oo ammaan yahay. Mas'uul kama nihin khasaaraha ka yimaada xog khaldan oo la geliyay, password qof kale la siiyay, ama go'a internet-ka iyo korontada. Ilaa inta sharcigu oggol yahay, mas'uuliyaddeennu kama badnaan karto lacagta uu dugsigu na siiyay 12-kii bilood ee ugu dambeeyay.",
        ],
      },
      {
        heading: "Isbeddelka shuruudaha",
        paragraphs: [
          "Haddii shuruudahan wax muhiim ah laga beddelo, dugsiyada ayaan u sheegaynaa ka hor inta aysan dhaqan gelin. Isticmaalka kadib waxaa loo qaadanayaa oggolaansho.",
        ],
      },
      {
        heading: "Sharciga",
        paragraphs: ["Shuruudahan waxaa xukuma sharciga Jamhuuriyadda Federaalka Dimuqraadiga ah ee Itoobiya."],
      },
      {
        heading: "Nala soo xidhiidh",
        paragraphs: ["Su'aal ku saabsan shuruudahan? Nagala soo xidhiidh:"],
        contact: true,
      },
    ],
  },
};
