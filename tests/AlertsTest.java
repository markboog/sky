package org.markboog.sky;

import java.util.*;

/** Checks upcoming event alert filtering, lead time, deduping, ordering, and cap without Android stubs. */
public final class AlertsTest {
    private static int count;
    private static void check(boolean ok,String what) { if (!ok) throw new AssertionError(what); count++; }

    private static Set<String> set(String... categories) {
        return new HashSet<>(Arrays.asList(categories));
    }

    public static void main(String[] args) {
        long now=1_700_000_000_000L;
        long min=60_000L;
        List<Alerts.Entry> entries=new ArrayList<>(Arrays.asList(
            new Alerts.Entry("iss","ISS:1","ISS · NW",now+40*min),
            new Alerts.Entry("iss","ISS:1","ISS · NW",now+40*min), // duplicate
            new Alerts.Entry("iss","ISS:past","ISS · old",now-5*min), // past event
            new Alerts.Entry("iss","ISS:late","ISS · soon",now+5*min), // fireAt in past with lead=10
            new Alerts.Entry("starlink","Starlink:1","Starlink · 12 satellites · W",now+25*min),
            new Alerts.Entry("planets","Jupiter:1","Jupiter · SW",now+90*min),
            new Alerts.Entry("sun","sun:Sunset:1","Sunset",now+120*min)
        ));

        // All off => nothing scheduled
        check(Alerts.planEntries(set(),10,entries,now).isEmpty(),"all off");

        // Single category on => only that category, deduped, skipping past/late
        List<Alerts.Item> issOnly=Alerts.planEntries(set("iss"),10,entries,now);
        check(issOnly.size()==1,"iss only count "+issOnly.size());
        check("iss".equals(issOnly.get(0).category),"iss category");
        check(issOnly.get(0).fireAt==now+30*min,"iss lead 10");
        check(issOnly.get(0).text.equals("ISS · NW (in 10 min)"),"iss text "+issOnly.get(0).text);
        check(issOnly.get(0).title.equals("ISS pass"),"iss title");

        // Lead 0 keeps the soon event and labels starting now
        List<Alerts.Item> issZero=Alerts.planEntries(set("iss"),0,entries,now);
        check(issZero.size()==2,"iss lead 0 count "+issZero.size());
        check(issZero.get(0).text.equals("ISS · soon · starting now"),"lead 0 text");

        // All on => ordered chronologically by fireAt
        List<Alerts.Item> all=Alerts.planEntries(set(Alerts.CATEGORIES),10,entries,now);
        check(all.size()==4,"all count "+all.size());
        check("starlink".equals(all.get(0).category) && "iss".equals(all.get(1).category)
            && "planets".equals(all.get(2).category) && "sun".equals(all.get(3).category),"sorted order");

        // Invalid lead falls back to 10
        List<Alerts.Item> badLead=Alerts.planEntries(set("iss"),99,Collections.singletonList(new Alerts.Entry("iss","ISS:2","ISS · E",now+40*min)),now);
        check(badLead.get(0).fireAt==now+30*min,"bad lead normalized to 10");

        // Special characters sanitized cleanly in URI
        List<Alerts.Item> special=Alerts.planEntries(set("events"),5,Collections.singletonList(new Alerts.Entry("events","Moon near Venus / test","Moon near Venus",now+30*min)),now);
        check(!special.get(0).uri.contains(" ") && !special.get(0).uri.contains("/test"),"uri sanitized "+special.get(0).uri);

        // Cap at 40 alarms
        List<Alerts.Entry> many=new ArrayList<>();
        for (int i=0;i<60;i++) many.add(new Alerts.Entry("iss","ISS:"+i,"ISS "+i,now+(60+i*10)*min));
        check(Alerts.planEntries(set("iss"),10,many,now).size()==40,"cap at 40");

        System.out.println(count+" checks passed");
    }
}
