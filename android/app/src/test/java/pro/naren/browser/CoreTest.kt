package pro.naren.browser

import org.junit.Assert.*
import org.junit.Test
import java.io.File

class CoreTest {
    private val shield = Shield { File("src/main/assets/$it").readBytes() }
    private val news = "news.example.com"
    @Test fun addresses() {
        val g = "https://www.google.com/search?q="
        val r = { s: String -> Web.resolve(s, "Google") }
        assertEquals("https://naren.pro", r("naren.pro")); assertEquals("https://cbse.gov.in/results?x=1", r("cbse.gov.in/results?x=1")); assertEquals(g + "what+is+dna", r("what is dna")); assertEquals("http://192.168.1.1", r("192.168.1.1")); assertEquals(g + "main.py", r("main.py")); assertEquals(g + "javascript%3Aalert%281%29", r("javascript:alert(1)")); assertEquals("https://duckduckgo.com/?q=%E0%A4%AD%E0%A4%BE%E0%A4%B0%E0%A4%A4", Web.resolve("भारत", "DuckDuckGo")) }
    @Test fun sites() { assertEquals("cbse.gov.in", Web.site("www.results.cbse.gov.in")); assertEquals("google.com", Web.site("docs.google.com")); assertEquals("a.github.io", Web.site("x.a.github.io")); assertEquals("naren.pro", Web.host("https://user@NareN.pro:443/a b?c")) }
    @Test fun blocksRealAdsAndTrackers() { for (h in listOf("pagead2.googlesyndication.com", "securepubads.g.doubleclick.net", "www.google-analytics.com")) assertNotNull(h, shield.match(h, news, true, true)); for (h in listOf("cdn.jsdelivr.net", "ncert.nic.in", "naren.pro", "fonts.gstatic.com", "www.youtube.com")) assertNull(h, shield.match(h, news, true, true)); assertNull(shield.match("www.google-analytics.com", news, false, false)) }
    @Test fun everyListedThreatIsFound() { val all = File("../../desktop/assets/shield/threats.txt").readLines().filter { it.isNotBlank() }.filterIndexed { i, _ -> i % 40 == 0 }; val hit = all.count { shield.threat(it.lowercase()) }; assertTrue("$hit of ${all.size}", hit > all.size * 0.99); for (h in listOf("naren.pro", "google.com", "cbse.gov.in", "onlinesbi.sbi", "vercel.app", "irctc.co.in")) assertFalse(h, shield.threat(h)) }
    @Test fun cleanLinks() { assertEquals("https://a.com/p?id=5#top", Web.clean("https://a.com/p?utm_source=x&id=5&fbclid=z#top")); assertEquals("https://a.com/?q=a+b%20c&x", Web.clean("https://a.com/?q=a+b%20c&x")); assertEquals("https://ncert.nic.in/a", Web.clean("https://l.facebook.com/l.php?u=https%3A%2F%2Fncert.nic.in%2Fa%3Futm_medium%3Dq&h=1")); assertEquals("https://naren.pro/", Web.clean("https://www.google.com/url?q=https://naren.pro/&sa=D")); assertEquals("https://news.example.com/amp/x", Web.clean("https://www.google.com/amp/s/news.example.com/amp/x")); assertEquals("https://youtu.be/abc?t=30", Web.clean("https://youtu.be/abc?si=zz&t=30")); val bad = "https://www.google.com/url?q=javascript:alert(1)"; assertEquals(bad, Web.clean(bad)) }
    @Test fun desktopSite() {
        val b = "Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36"
        assertEquals("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 NareN", Web.agent(b, true)); assertTrue(Web.agent(b, false).contains("Android 14") && Web.agent(b, false).contains("Mobile") && !Web.agent(b, false).contains("wv"))
        assertEquals("https://www.youtube.com/watch?v=abc&t=5", Web.full("https://m.youtube.com/watch?v=abc&t=5")); assertEquals("https://hi.wikipedia.org/wiki/x", Web.full("https://hi.m.wikipedia.org/wiki/x")); for (u in listOf("https://www.youtube.com/", "https://m.example.com/a", "https://naren.pro/?u=https://m.youtube.com/")) assertEquals(u, Web.full(u)) }
    @Test fun quickYoutube() { val m = "https://m.youtube.com"; assertEquals(m, Web.quick("https://www.youtube.com")); assertEquals("$m/watch?v=abc&list=1", Web.quick("http://youtube.com/watch?v=abc&list=1")); assertEquals("$m/watch?v=dQw4w9WgXcQ&t=5", Web.quick("https://youtu.be/dQw4w9WgXcQ?t=5")); assertEquals("$m/@naren", Web.quick("https://www.youtube.com/@naren")); for (u in listOf("https://www.youtube.com/embed/x", "https://www.youtube.com/redirect?q=x", "https://studio.youtube.com/", "https://fakeyoutube.com/watch?v=1", "$m/watch?v=1")) assertEquals(u, Web.quick(u)) }
    @Test fun suggestions() {
        val l = listOf(Place("Bang Bang - YouTube", "https://m.youtube.com/watch?v=1", tab = 2), Place("CBSE results", "https://www.cbse.gov.in/results", star = true), Place("CBSE", "https://www.cbse.gov.in/", visits = 9), Place("you - Google Search", "https://www.google.com/search?q=youtube", visits = 3), Place("YouTube", "https://m.youtube.com/", visits = 4), Place("CBSE again", "https://cbse.gov.in", visits = 1), Place("केंद्रीय विद्यालय", "https://kvsangathan.nic.in/", visits = 1))
        val f = { q: String -> Web.suggest(q, l).map { it.url } }
        assertEquals(listOf("https://m.youtube.com/watch?v=1", "https://m.youtube.com/", "https://www.google.com/search?q=youtube"), f("you")); assertEquals(listOf("https://www.cbse.gov.in/", "https://www.cbse.gov.in/results"), f("cbse")); assertEquals("https://www.cbse.gov.in/results", f("results cbse").first()); assertEquals("https://kvsangathan.nic.in/", f("विद्या").first())
        assertEquals("https://m.youtube.com/watch?v=1", f("").first()); assertTrue(f("zzz").isEmpty()); assertTrue(f("(").isEmpty()); assertEquals(f("cbse"), f("https://www.cbse"))
    }
    @Test fun googleRefusal() { val r = "https://accounts.google.com/v3/signin/rejected?continue=https%3A%2F%2Fmail.google.com%2Fmail%2F&x=1"; assertTrue(Web.refused(r)); assertEquals("https://mail.google.com/mail/", Web.goal(r)); assertEquals("https://mail.google.com/", Web.goal("https://accounts.google.com/signin/rejected?continue=https%3A%2F%2Fevil.com%2F")); assertFalse(Web.refused("https://accounts.google.com/v3/signin/identifier")); assertFalse(Web.refused("https://a.com/signin/rejected")) }
    @Test fun studyList() { val l = listOf("cbse.gov.in", " https://naren.pro/x "); assertTrue(Web.listed("www.cbse.gov.in", l)); assertTrue(Web.listed("naren.pro", l)); assertFalse(Web.listed("fakecbse.gov.in", l)); assertFalse(Web.listed("cbse.gov.in.evil.com", l)) }
    @Test fun translationsComplete() {
        val keys = { f: String -> Regex("name=\"(\\w+)\"").findAll(File("src/main/res/$f/strings.xml").readText()).map { it.groupValues[1] }.toSet() }
        assertEquals(keys("values"), keys("values-hi")) }
}
