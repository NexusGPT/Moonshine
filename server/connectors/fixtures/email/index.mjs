/* The fixture e-mail connector (invented test connector): send() keeps nothing and sends nothing; it counts the e-mails
   and answers an id. No key: connect.test() answers connected. */

let sent = 0;
export default {
  label: "Fixture e-mail",
  connect: { test: async () => ({ state: "connected" }) },
  send: async () => ({ id: `fixture-mail-${++sent}` }),
};
