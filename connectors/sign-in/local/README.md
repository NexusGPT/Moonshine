# The local sign-in: limits on guesses and the address of a person

The local sign-in (Better Auth, kept in the app's own database) counts failed sign-ins and sign-ups to slow down someone
who guesses passwords or invitation codes:

- **By address:** 10 sign-ins and 10 sign-ups a minute from one address (the library's own rate limit).
- **By e-mail and address:** 5 refusals of one e-mail from one address within 15 minutes close that e-mail for that
  address only, for 15 minutes after the last refusal. While it is closed, the answer is the ordinary refusal.
- **By e-mail, from every address together:** 30 refusals of one e-mail within 15 minutes make each further try of that
  e-mail wait one second. It never closes the e-mail.

## Which address counts

By default, the address of the network connection itself. Nothing a caller sends (a header such as X-Forwarded-For)
changes it.

If the app runs behind your own reverse proxy (a web server or load balancer in front of it), every person arrives from
the proxy's address. Then name the proxy:

    MOONSHINE_TRUSTED_PROXIES=10.0.0.5

A comma-separated list of IP addresses, off by default. Only a request that comes from one of these addresses has its
X-Forwarded-For read: the last address in it that is not one of your proxies is the person. A forwarded header from any
other caller is ignored.

## What the setting does not cover

- **Several people on one machine.** People who use the app on the machine that runs it all come from 127.0.0.1. For the
  limits they are one address: one of them can close a colleague's e-mail on that machine for 15 minutes by trying wrong
  passwords, and they share the 10 sign-ins a minute.
- **People behind one office address.** People who reach the app from one office network usually share that network's
  public address. For the limits they are one address, with the same effects. The setting cannot tell them apart: no
  proxy of yours knows who is behind that address.
