package org.markboog.sky;

/** Checks Starlink TLE trimming across launch groups, rollover, and invalid entries. */
public final class OrbitsTest {
    private static int count;
    private static void check(boolean ok,String what) { if (!ok) throw new AssertionError(what); count++; }

    public static void main(String[] args) {
        String sample=
            "STARLINK-1001\n1 44700C 19074A   26363.20000000  .00000000  00000+0  00000-0 0  9991\n2 44700  53.0000 100.0000 0001000 000.0000 000.0000 15.00000000    11\n"+
            "NOTSTARLINK-1\n1 99999C 27001A   26363.20000000  .00000000  00000+0  00000-0 0  9991\n2 99999  53.0000 100.0000 0001000 000.0000 000.0000 15.00000000    11\n"+
            "STARLINK-38001\n1 60001C 26159A   26363.20000000  .00000000  00000+0  00000-0 0  9991\n2 60001  53.0000 100.0000 0001000 000.0000 000.0000 15.00000000    11\n"+
            "STARLINK-38002\n1 60002C 26159B   26363.20000000  .00000000  00000+0  00000-0 0  9991\n2 60002  53.0000 100.0000 0001000 000.0000 000.0000 15.00000000    11\n"+
            "STARLINK-39001\n1 61001C 27001A   27001.20000000  .00000000  00000+0  00000-0 0  9991\n2 61001  53.0000 100.0000 0001000 000.0000 000.0000 15.00000000    11\n";
        // Should pick 27001 first (year rollover > 26159) and fill with 26159 since 27001 only has 1 sat (< 12)
        String trimmed=Orbits.trimStarlink(sample,10);
        String[] lines=trimmed.split("\n");
        check(lines.length==9,"expected 3 satellites (9 lines), got "+lines.length);
        check("STARLINK-39001".equals(lines[0]),"newest launch 27001 comes first");
        check(!trimmed.contains("NOTSTARLINK"),"drops non-starlink");
        check(!trimmed.contains("STARLINK-1001"),"stops after 2 newest launch groups");

        // Cap test
        StringBuilder many=new StringBuilder();
        for (int i=0;i<50;i++) {
            many.append("STARLINK-38").append(String.format("%03d",i))
                .append("\n1 ").append(60000+i).append("C 26159A   26363.20000000  .00000000  00000+0  00000-0 0  9991\n")
                .append("2 ").append(60000+i).append("  53.0000 100.0000 0001000 000.0000 000.0000 15.00000000    11\n");
        }
        check(Orbits.trimStarlink(many.toString(),20).split("\n").length==60,"capped at 20 sats");
        check(Orbits.trimStarlink("<html>error</html>",20).isEmpty(),"rejects html");
        System.out.println(count+" checks passed");
    }
}
