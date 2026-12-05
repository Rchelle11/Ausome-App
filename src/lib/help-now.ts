/**
 * "What to do right now" quick cards for common hard moments.
 * Short, non-punitive steps drafted from the sources listed on each linked CalmSteps
 * guide (AAP HealthyChildren.org, National Autistic Society, Raising Children Network).
 * Not yet professionally reviewed — the page says so.
 */
type L = { en: string; fil: string };
type LList = { en: string[]; fil: string[] };

export type Situation = {
  slug: string;
  emoji: string;
  title: L;
  /** Simple words a parent can say. */
  say: L;
  rightNow: LList;
  doThis: LList;
  avoid: LList;
  after: LList;
  /** Urgent warning shown in red, if any. */
  urgent?: L;
  /** Related full CalmSteps guide. */
  guide: string;
};

export const SITUATIONS: Situation[] = [
  {
    slug: "hitting",
    emoji: "✋",
    title: { en: "Hitting", fil: "Nanghahampas / Nananakit" },
    say: { en: "\"I won't let you hit. You're angry. I'm here.\"", fil: "\"Hindi kita hahayaang manakit. Galit ka. Nandito ako.\"" },
    rightNow: {
      en: ["Calmly move yourself or the other child out of reach.", "Gently block or hold the hand if you need to stop a hit — then let go.", "Keep your voice low and slow."],
      fil: ["Mahinahong lumayo o ilayo ang ibang bata para hindi maabot.", "Dahan-dahang harangin o hawakan ang kamay kung kailangan para pigilan ang hampas — tapos bitawan.", "Panatilihing mahina at mabagal ang boses."],
    },
    doThis: {
      en: ["Name the feeling in a few words: \"You're mad.\"", "Offer a safe way to let it out: stomp feet, squeeze a pillow, push the wall.", "Show the \"break\" or \"help\" card so your child has another way to tell you."],
      fil: ["Pangalanan ang damdamin sa ilang salita: \"Galit ka.\"", "Mag-alok ng ligtas na paraan para mailabas ito: pumadyak, pisilin ang unan, itulak ang pader.", "Ipakita ang \"break\" o \"help\" card para may ibang paraan siyang masabi ito."],
    },
    avoid: {
      en: ["Hitting or spanking back — it teaches that hitting is okay.", "Yelling or long lectures in the moment.", "Shaming: \"Bad boy/girl!\""],
      fil: ["Paghampas o pagpalo pabalik — natututunan niyang okay manakit.", "Pagsigaw o mahabang sermon habang nangyayari ito.", "Pagpapahiya: \"Ang sama mong bata!\""],
    },
    after: {
      en: ["When calm, reconnect warmly. Show the gentle way: \"Gentle hands\" (soft touch).", "Write down what happened before. Hitting often comes from overwhelm, pain or not being understood."],
      fil: ["Kapag kalmado na, yakapin o lapitan nang malambing. Ituro ang tamang paraan: \"Gentle hands\" (marahang hawak).", "Isulat kung ano ang nangyari bago nito. Madalas nanggagaling ang pananakit sa sobrang pagod/ingay, sakit, o hindi pagkakaintindihan."],
    },
    guide: "aggression",
  },
  {
    slug: "tantrum",
    emoji: "😤",
    title: { en: "Tantrum", fil: "Nagtatantrum" },
    say: { en: "\"You really want it. The answer is still no. I'll stay with you.\"", fil: "\"Gustong-gusto mo talaga. Hindi pa rin puwede. Sasamahan kita.\"" },
    rightNow: {
      en: ["Make sure your child and others are safe.", "Stay calm and close. Take a slow breath first.", "Use very few words."],
      fil: ["Siguraduhing ligtas ang anak mo at ang iba.", "Manatiling kalmado at malapit. Huminga muna nang malalim.", "Kaunting salita lang."],
    },
    doThis: {
      en: ["Hold the limit kindly — don't give in to what started it just to stop the crying.", "For toddlers, gently distract: \"Look, a bird!\" or offer a different choice.", "Let screaming or crying pass while you stay nearby — ignore the tantrum, not your child."],
      fil: ["Panindigan ang limitasyon nang malumanay — huwag ibigay ang gusto niya para lang tumahimik.", "Sa toddler, ilihis ang atensyon: \"Tingnan mo, may ibon!\" o mag-alok ng ibang pagpipilian.", "Hayaang lumipas ang iyak o sigaw habang malapit ka — huwag pansinin ang tantrum, pero huwag iwan ang bata."],
    },
    avoid: {
      en: ["Spanking, threats or shouting.", "Arguing or explaining a lot while your child is upset.", "Laughing at or filming your child."],
      fil: ["Pagpalo, pananakot o pagsigaw.", "Pakikipagtalo o mahabang paliwanag habang galit siya.", "Pagtawanan o i-video ang bata."],
    },
    after: {
      en: ["Hug and praise calming down: \"You calmed your body. Good job.\"", "Notice patterns: tantrums are more likely when hungry, tired or at transitions. Plan snacks and rest."],
      fil: ["Yakapin at purihin ang pagkalma: \"Kumalma ka na. Ang galing mo.\"", "Pansinin ang pattern: mas madalas mag-tantrum kapag gutom, antok, o lilipat ng gawain. Magplano ng meryenda at pahinga."],
    },
    guide: "frustration",
  },
  {
    slug: "crying",
    emoji: "😢",
    title: { en: "Crying that won't stop", fil: "Umiiyak nang tuloy-tuloy" },
    say: { en: "\"I'm here. You're safe.\"", fil: "\"Nandito ako. Ligtas ka.\"" },
    rightNow: {
      en: ["Check quickly: hungry? thirsty? tired? diaper? too hot/cold? in pain?", "Lower noise and light.", "Stay close and calm."],
      fil: ["Mabilis na tingnan: gutom? nauuhaw? antok? diaper? mainit/malamig? may masakit?", "Hinaan ang ingay at ilaw.", "Manatiling malapit at kalmado."],
    },
    doThis: {
      en: ["Comfort the way your child likes it — a firm hug, or space with you nearby.", "Offer a comfort item, water or a familiar song.", "Show two pictures or items so your child can point to what they need."],
      fil: ["Aluin sa paraang gusto niya — mahigpit na yakap, o konting espasyo habang malapit ka.", "Mag-alok ng paboritong gamit, tubig o pamilyar na kanta.", "Magpakita ng dalawang larawan o bagay para maituro niya ang kailangan niya."],
    },
    avoid: {
      en: ["\"Stop crying!\" or \"Big kids don't cry.\"", "Forcing eye contact or hugs if your child pushes away.", "Never shake a child. If you feel overwhelmed, put your child somewhere safe and step away for a few minutes."],
      fil: ["\"Tumahan ka na!\" o \"Malaki ka na, bawal umiyak.\"", "Pilitin siyang tumingin o yumakap kung itinutulak ka.", "Huwag kailanman yugyugin ang bata. Kung sobra na ang pagod mo, ilagay siya sa ligtas na lugar at lumayo muna nang ilang minuto."],
    },
    after: {
      en: ["Offer a drink, snack and quiet time.", "Record when and where it happened to find patterns."],
      fil: ["Bigyan ng tubig, meryenda at tahimik na oras.", "Itala kung kailan at saan nangyari para makita ang pattern."],
    },
    urgent: {
      en: "Get medical help if there is fever, vomiting, injury, trouble breathing, unusual sleepiness, or crying that sounds very different and won't settle.",
      fil: "Magpatingin agad kung may lagnat, pagsusuka, sugat, hirap huminga, sobrang antok, o kakaibang iyak na hindi tumitigil.",
    },
    guide: "crying",
  },
  {
    slug: "meltdown",
    emoji: "🌪️",
    title: { en: "Meltdown (overwhelmed)", fil: "Meltdown (sobrang overwhelmed)" },
    say: { en: "(Say very little.) \"I'm here.\"", fil: "(Kaunting salita lang.) \"Nandito ako.\"" },
    rightNow: {
      en: ["Make the space safe: move hard or sharp things away, away from roads and stairs.", "Stop all demands.", "Reduce noise, light and people around."],
      fil: ["Gawing ligtas ang paligid: ilayo ang matitigas o matutulis na bagay, malayo sa kalsada at hagdan.", "Itigil muna ang lahat ng utos o hinihingi.", "Bawasan ang ingay, ilaw at tao sa paligid."],
    },
    doThis: {
      en: ["Stay close and calm. Wait — a meltdown has to pass.", "Offer ear defenders, a blanket or a comfort item.", "Remember: this is not misbehaviour. Your child's body is overwhelmed."],
      fil: ["Manatiling malapit at kalmado. Maghintay — kailangang lumipas ang meltdown.", "Mag-alok ng ear defenders, kumot o paboritong gamit.", "Tandaan: hindi ito pagiging pasaway. Sobrang na-overwhelm lang ang katawan niya."],
    },
    avoid: {
      en: ["Punishment, shouting or threats.", "Lots of talking or questions.", "Holding your child down (unless needed for immediate safety)."],
      fil: ["Parusa, pagsigaw o pananakot.", "Maraming salita o tanong.", "Pagpigil o pagdagan sa bata (maliban kung kailangan agad para sa kaligtasan)."],
    },
    after: {
      en: ["Rest, water and quiet. Your child may be very tired.", "Later, think about what came before (noise, change, tiredness) and plan for next time."],
      fil: ["Pahinga, tubig at katahimikan. Maaaring pagod na pagod siya.", "Mamaya, isipin kung ano ang nauna (ingay, pagbabago, pagod) at magplano para sa susunod."],
    },
    guide: "meltdowns",
  },
  {
    slug: "biting",
    emoji: "🦷",
    title: { en: "Biting", fil: "Nangangagat" },
    say: { en: "\"No biting. Biting hurts. You can bite this.\"", fil: "\"Bawal mangagat. Masakit ang kagat. Ito ang puwede mong kagatin.\"" },
    rightNow: {
      en: ["Calmly move your child away from the person.", "Comfort and check the person who was bitten first.", "Use a calm, firm, short sentence."],
      fil: ["Mahinahong ilayo ang bata sa taong kinagat.", "Unahing aluin at tingnan ang kinagat.", "Gumamit ng kalmado, matatag at maikling pangungusap."],
    },
    doThis: {
      en: ["If your child bites a lot or chews things, offer a safe chew toy — some children need mouth input.", "Watch for signs before biting (frustration, crowding, teething, tiredness) and step in early."],
      fil: ["Kung madalas mangagat o ngumuya ng gamit, mag-alok ng ligtas na chew toy — may batang kailangan ng sensory input sa bibig.", "Bantayan ang senyales bago mangagat (inis, siksikan, nagngingipin, antok) at umagap agad."],
    },
    avoid: {
      en: ["Biting back \"so they know how it feels\".", "Big reactions — a calm response works better.", "Long explanations."],
      fil: ["Pagkagat pabalik \"para malaman niya ang pakiramdam\".", "Malaking reaksyon — mas epektibo ang kalmadong tugon.", "Mahabang paliwanag."],
    },
    after: {
      en: ["Wash any bite that broke the skin and see a doctor if it looks infected.", "Teach words or signs for \"stop\", \"mine\" and \"help\"."],
      fil: ["Hugasan ang kagat na nagsugat at magpatingin kung mukhang naimpeksyon.", "Ituro ang salita o senyas para sa \"stop\", \"akin\" at \"tulong\"."],
    },
    guide: "aggression",
  },
  {
    slug: "throwing",
    emoji: "🧱",
    title: { en: "Throwing things", fil: "Nagbabato ng gamit" },
    say: { en: "\"I won't let you throw that. You can throw the soft ball.\"", fil: "\"Hindi puwedeng ibato iyan. Itong malambot na bola ang puwede mong ibato.\"" },
    rightNow: {
      en: ["Move other children and breakable or hard things away.", "Calmly take away items that could hurt someone."],
      fil: ["Ilayo ang ibang bata at ang mga babasagin o matitigas na bagay.", "Mahinahong kunin ang mga gamit na puwedeng makasakit."],
    },
    doThis: {
      en: ["Give a safe thing to throw (soft ball, pillow) if your child needs to move.", "Check the reason: frustration with a toy? Wanting attention? Overwhelm? Help with that."],
      fil: ["Magbigay ng ligtas na puwedeng ibato (malambot na bola, unan) kung kailangan niyang gumalaw.", "Alamin ang dahilan: nainis sa laruan? Gusto ng pansin? Overwhelmed? Tulungan doon."],
    },
    avoid: {
      en: ["Throwing things back or yelling.", "Taking away all toys as punishment."],
      fil: ["Pagbato pabalik o pagsigaw.", "Pagkuha ng lahat ng laruan bilang parusa."],
    },
    after: {
      en: ["Clean up together, calmly — not as punishment, just \"we fix it together\".", "Practise throwing games outside so the need to throw has a safe place."],
      fil: ["Sabay na magligpit nang kalmado — hindi parusa, kundi \"sabay nating aayusin\".", "Maglaro ng pagbato sa labas para may ligtas na lugar ang pangangailangang ito."],
    },
    guide: "aggression",
  },
  {
    slug: "screaming",
    emoji: "😱",
    title: { en: "Screaming", fil: "Sumisigaw" },
    say: { en: "(Softly) \"Too loud? Let's go somewhere quiet.\"", fil: "(Mahina) \"Masyadong maingay? Tara sa tahimik na lugar.\"" },
    rightNow: {
      en: ["Check if something is too loud, bright or crowded — move somewhere quieter.", "Speak softly; don't shout over the screaming."],
      fil: ["Tingnan kung may sobrang ingay, liwanag o siksikan — lumipat sa mas tahimik.", "Magsalita nang mahina; huwag sumigaw para lang marinig."],
    },
    doThis: {
      en: ["Offer ear defenders or a calm corner.", "Check needs: hungry, tired, hurt, wanting something?", "Offer the AAC board or pictures so your child can show you."],
      fil: ["Mag-alok ng ear defenders o kalmadong sulok.", "Tingnan ang pangangailangan: gutom, antok, may masakit, may gusto?", "Ipakita ang AAC board o mga larawan para maipakita niya ang gusto niya."],
    },
    avoid: {
      en: ["Screaming back or covering your child's mouth.", "Punishing — screaming is often communication or overwhelm."],
      fil: ["Pagsigaw pabalik o pagtakip sa bibig niya.", "Pagpaparusa — madalas, paraan ito ng pakikipag-usap o senyales ng overwhelm."],
    },
    after: {
      en: ["Praise quiet voice later: \"Nice soft voice.\"", "Note where and when screaming happens."],
      fil: ["Purihin ang mahinang boses mamaya: \"Ang ganda ng mahina mong boses.\"", "Itala kung saan at kailan siya sumisigaw."],
    },
    guide: "sensory-overload",
  },
  {
    slug: "self-hurt",
    emoji: "🤕",
    title: { en: "Hurting themselves (head-banging, biting self)", fil: "Sinasaktan ang sarili (inuuntog ang ulo, kinakagat ang sarili)" },
    say: { en: "(Calmly) \"I'll keep you safe.\"", fil: "(Mahinahon) \"Aalagaan kita, ligtas ka.\"" },
    rightNow: {
      en: ["Safety first: put a cushion or your hand between their head and hard surfaces.", "Move hard objects away.", "Stay calm and close; lower noise and demands."],
      fil: ["Kaligtasan muna: maglagay ng unan o ang iyong kamay sa pagitan ng ulo at matigas na bagay.", "Ilayo ang matitigas na bagay.", "Manatiling kalmado at malapit; bawasan ang ingay at mga utos."],
    },
    doThis: {
      en: ["Check for pain or illness — ears, teeth, tummy, constipation can cause this.", "Offer comfort and a way to communicate (\"hurt\", \"help\", \"break\")."],
      fil: ["Tingnan kung may sakit — tainga, ngipin, tiyan, o hindi makadumi ay puwedeng dahilan.", "Aluin at bigyan ng paraan para magsabi (\"masakit\", \"tulong\", \"break\")."],
    },
    avoid: {
      en: ["Shouting or punishing.", "Ignoring it — this always needs attention."],
      fil: ["Pagsigaw o pagpaparusa.", "Pagbalewala — kailangan itong bigyang-pansin palagi."],
    },
    after: {
      en: ["Check for injuries.", "Record each episode and talk to your pediatrician or therapist soon."],
      fil: ["Tingnan kung may sugat o bukol.", "Itala ang bawat pangyayari at kausapin agad ang pediatrician o therapist."],
    },
    urgent: {
      en: "If there is a serious injury, bleeding that won't stop, vomiting or unusual sleepiness after hitting the head, call 911 or go to the nearest emergency room.",
      fil: "Kung may malubhang sugat, pagdurugong hindi tumitigil, pagsusuka o kakaibang antok matapos mauntog, tumawag sa 911 o pumunta sa pinakamalapit na emergency room.",
    },
    guide: "self-injury",
  },
  {
    slug: "running-away",
    emoji: "🏃",
    title: { en: "Running away", fil: "Tumatakbo palayo" },
    say: { en: "\"Stop! Hold my hand.\" (Practise this when calm.)", fil: "\"Stop! Hawak sa kamay ko.\" (Sanayin ito kapag kalmado.)" },
    rightNow: {
      en: ["Go after your child immediately — stay between them and roads or water.", "Hold hands near roads, parking lots and exits."],
      fil: ["Habulin agad — pumuwesto sa pagitan niya at ng kalsada o tubig.", "Hawakan ang kamay malapit sa kalsada, parking at labasan."],
    },
    doThis: {
      en: ["Prepare before going out: show pictures of where you're going and bring comfort items.", "Plan quiet breaks and an exit in busy places."],
      fil: ["Maghanda bago umalis: ipakita ang larawan ng pupuntahan at magdala ng paboritong gamit.", "Magplano ng tahimik na pahinga at labasan sa mataong lugar."],
    },
    avoid: {
      en: ["Chasing in a way that feels like a game in a dangerous place — move calmly but quickly.", "Punishment afterwards."],
      fil: ["Paghahabol na parang laro sa delikadong lugar — kumilos nang kalmado pero mabilis.", "Parusa pagkatapos."],
    },
    after: {
      en: ["Consider an ID bracelet or card with your phone number, and door locks or alarms at home.", "Practise \"stop\" as a fun game at home."],
      fil: ["Gumamit ng ID bracelet o card na may numero mo, at kandado o alarm sa pinto sa bahay.", "Sanayin ang \"stop\" bilang masayang laro sa bahay."],
    },
    urgent: {
      en: "If your child is missing, search right away — check nearby water first (pools, canals, tanks) — and call 911.",
      fil: "Kung nawawala ang anak mo, maghanap agad — unahing tingnan ang malapit na tubig (pool, kanal, tangke) — at tumawag sa 911.",
    },
    guide: "public-distress",
  },
  {
    slug: "wont-stop",
    emoji: "⏰",
    title: { en: "Won't stop an activity", fil: "Ayaw tumigil sa ginagawa" },
    say: { en: "\"First shoes, then car. Bring your toy.\"", fil: "\"Una sapatos, tapos sasakyan. Dalhin mo ang laruan mo.\"" },
    rightNow: {
      en: ["Get down to your child's level and connect with what they're doing first.", "Give a clear, short instruction."],
      fil: ["Bumaba sa level niya at makisali muna sa ginagawa niya.", "Magbigay ng malinaw at maikling utos."],
    },
    doThis: {
      en: ["Give warnings before the change: \"2 more minutes\", with a visual timer.", "Use First–Then: \"First bath, then story.\"", "Let your child bring a transition object."],
      fil: ["Magbigay ng paalala bago lumipat: \"2 minuto pa\", gamit ang timer na nakikita niya.", "Gamitin ang Una–Tapos: \"Una ligo, tapos kuwento.\"", "Hayaan siyang magdala ng paboritong gamit."],
    },
    avoid: {
      en: ["Surprise endings — suddenly taking things away.", "Long explanations."],
      fil: ["Biglaang pagtatapos — biglang pagkuha ng gamit.", "Mahabang paliwanag."],
    },
    after: {
      en: ["Praise the switch, even a small one: \"You came! Thank you.\""],
      fil: ["Purihin ang paglipat, kahit maliit: \"Sumama ka! Salamat.\""],
    },
    guide: "transitions",
  },
];
